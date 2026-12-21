import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseDatabase, getStudyResultsCollectionName } from "@/lib/firebaseAdmin";

import { buildResultAssignment } from "@/lib/resultAssignment";
import { hashState, resultDocumentId } from "@/lib/resultStorage";
import { participantCode } from "@/lib/config";
import type { StudyState } from "@/types/study";

export const runtime = "nodejs";

function sanitizeId(value: string) {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (
      body?.consent?.accepted !== true ||
      typeof body?.consent?.acceptedAt !== "string" ||
      body.consent.acceptedAt.length === 0
    ) {
      return NextResponse.json(
        { ok: false, error: "A valid consent record is required before saving study data." },
        { status: 400 }
      );
    }

    const rawParticipantId = body?.participant?.participantId;
    const sessionId = body?.sessionId;
    if (
      typeof rawParticipantId !== "string" || !rawParticipantId.trim() ||
      typeof sessionId !== "string" || !sessionId.trim() || sessionId.length > 160 ||
      typeof body?.testMode !== "boolean" || body.phase !== "complete" ||
      !["A", "B", "C"].includes(body?.participant?.sequenceGroup) ||
      ![body.comprehensionOrder, body.preferencePlan, body.comprehensionResponses,
        body.preferenceResponses, body.interviewResponses].every(Array.isArray)
    ) {
      return NextResponse.json(
        { ok: false, error: "A completed study session with participant ID and trial data is required." },
        { status: 400 }
      );
    }

    const code = participantCode(rawParticipantId);
    if (!body.testMode && !code) {
      return NextResponse.json({ ok: false, error: "Enter an assigned participant number (1–10)." }, { status: 400 });
    }
    const participantId = code ?? sanitizeId(rawParticipantId);
    const db = getFirebaseDatabase();
    const collectionName = getStudyResultsCollectionName();
    const collection = db.collection(collectionName);
    const submittedAt = new Date().toISOString();
    const documentId = resultDocumentId(participantId, sessionId, body.testMode);
    const stateHash = hashState(body);
    const assignment = buildResultAssignment(body as StudyState);

    const resultToSave = {
      ...body,
      participantId,
      storageVersion: 2,
      stateHash,
      assignment,
      schemaVersion: body.schemaVersion ?? null,
      comprehensionOrder: Array.isArray(body?.comprehensionOrder)
        ? body.comprehensionOrder
        : [],
      responseSummary: {
        consentAccepted: true,
        studyMode: typeof body?.studyMode === "string" ? body.studyMode : "unknown",
        sessionId: typeof body?.sessionId === "string" ? body.sessionId : "",
        comprehensionCount: Array.isArray(body?.comprehensionResponses)
          ? body.comprehensionResponses.length
          : 0,
        preferenceCount: Array.isArray(body?.preferenceResponses)
          ? body.preferenceResponses.length
          : 0,
        interviewAnswerCount: Array.isArray(body?.interviewResponses)
          ? body.interviewResponses.filter(
              (response: { answer?: unknown }) =>
                typeof response?.answer === "string" && response.answer.trim().length > 0
            ).length
          : 0,
        hasPerImageWorkload: Array.isArray(body?.comprehensionResponses)
          ? body.comprehensionResponses.every(
              (response: { workload?: { mentalDemand?: unknown; frustration?: unknown } }) =>
                response?.workload?.mentalDemand !== undefined &&
                response?.workload?.frustration !== undefined
            )
          : false,
        practiceResponseRecorded:
          typeof body?.practiceResponse === "string" && body.practiceResponse.trim().length > 0,
        uncertainSpatialAnswerCount: Array.isArray(body?.comprehensionResponses)
          ? body.comprehensionResponses.reduce(
              (count: number, response: { spatialAnswers?: { isUncertain?: unknown }[] }) =>
                count +
                (Array.isArray(response?.spatialAnswers)
                  ? response.spatialAnswers.filter((answer) => answer?.isUncertain === true).length
                  : 0),
              0
            )
          : 0
      },
      serverSubmittedAt: submittedAt,
      createdAt: FieldValue.serverTimestamp(),
      appVersion: "blv-user-study-nextjs-v15-storage-v2"
    };

    // A retry or a repeated Save click for the same session must not create a
    // second result. Check old timestamp-based records too, without deleting them.
    const receipt = await db.runTransaction(async transaction => {
      const reference = collection.doc(documentId);
      const existing = await transaction.get(reference);
      const prior = existing.exists ? [existing] :
        (await transaction.get(collection.where("sessionId", "==", sessionId))).docs
          .filter(doc => doc.get("participantId") === participantId && doc.get("testMode") === body.testMode);

      if (prior.length) {
        const match = prior.find(doc => {
          if (doc.get("stateHash")) return doc.get("stateHash") === stateHash;
          const savedState = Object.fromEntries(Object.keys(body).map(key => [key, doc.get(key)]));
          return hashState(savedState) === stateHash;
        });
        if (!match) return null;
        return { documentId: match.id, savedAt: match.get("serverSubmittedAt") ?? submittedAt, alreadySaved: true };
      }

      transaction.create(reference, resultToSave);
      return { documentId, savedAt: submittedAt, alreadySaved: false };
    });
    if (!receipt) {
      return NextResponse.json(
        { ok: false, error: "A different result already exists for this session. Download a backup and contact the researcher before restarting." },
        { status: 409 }
      );
    }
    return NextResponse.json({
      ok: true,
      participantId,
      collection: collectionName,
      ...receipt
    });
  } catch (error) {
    console.error("Failed to save result to Firebase:", error);

    return NextResponse.json(
      {
        ok: false,
        error: "Failed to save result to Firebase. Retry or download a JSON backup."
      },
      { status: 500 }
    );
  }
}
