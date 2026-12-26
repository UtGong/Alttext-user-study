import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const modules = new Map();
const records = new Map();
const snapshot = id => ({
  id,
  exists: records.has(id),
  get: key => records.get(id)?.[key]
});
const collection = {
  doc: id => ({ id }),
  where: (field, op, value) => ({ field, value })
};
const db = {
  collection: () => collection,
  runTransaction: async callback => callback({
    get: async ref => ref.id
      ? snapshot(ref.id)
      : { docs: [...records.keys()].filter(id => records.get(id)[ref.field] === ref.value).map(snapshot) },
    create: (ref, data) => {
      assert.equal(records.has(ref.id), false);
      records.set(ref.id, data);
    }
  })
};
function loadStudyModule(id) {
  if (id === "@/lib/firebaseAdmin") return {
    getFirebaseDatabase: () => db,
    getStudyResultsCollectionName: () => "test-results"
  };
  if (id === "firebase-admin/firestore") return { FieldValue: { serverTimestamp: () => "mock timestamp" } };
  if (!id.startsWith("@/")) return require(id);
  if (modules.has(id)) return modules.get(id);
  const path = new URL("../" + id.slice(2), import.meta.url);
  if (id.endsWith(".json")) return JSON.parse(readFileSync(path, "utf8"));
  const code = ts.transpileModule(readFileSync(new URL(path.href + ".ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(loadStudyModule, module, module.exports);
  modules.set(id, module.exports);
  return module.exports;
}
const { createMockStudyData } = loadStudyModule("@/lib/mockStudyData");
const { buildResultAssignment } = loadStudyModule("@/lib/resultAssignment");
const { hashState } = loadStudyModule("@/lib/resultStorage");
const { STUDY_CONDITIONS } = loadStudyModule("@/lib/config");
const { POST } = loadStudyModule("@/app/api/save-result/route");

function completedState(number, sessionId = "session-" + number) {
  const base = {
    consent: { accepted: true, acceptedAt: "2026-12-21T12:00:00Z", version: "test" },
    participant: { participantId: String(number), sequenceGroup: "A" },
    selectedConditions: STUDY_CONDITIONS,
    studyMode: "full-study", schemaVersion: 15, sessionId, selectedAudioSpeed: 1, selectedVoiceURI: ""
  };
  return JSON.parse(JSON.stringify({ ...base, ...createMockStudyData(base) }));
}
async function save(state) {
  const response = await POST({ json: async () => state });
  return [response.status, await response.json()];
}

test("assignment snapshots preserve all scheduled and submitted orderings for P01–P10", () => {
  for (let i = 1; i <= 10; i++) {
    const state = completedState(i);
    const plan = buildResultAssignment(state);
    assert.equal(plan.participantNumber, i);
    assert.equal(plan.matchesNumberedSchedule, true);
    assert.equal(plan.matchesSessionPlan, true);
    assert.deepEqual(plan.issues, []);
    assert.equal(plan.planned.comprehension.length, 21);
    assert.equal(plan.planned.preference.length, 3);
    assert.deepEqual(plan.observed.preference.map(entry => entry.descriptionOrder),
      plan.planned.preference.map(entry => entry.descriptionOrder));
    assert.ok(state.comprehensionResponses.every(trial => typeof trial.presentedWordCount === "number"));
    assert.ok(state.preferenceResponses.every(trial => trial.randomizedOrder.every(item => typeof item.wordCount === "number")));
  }
});

test("schedule mismatches remain visible with the original submitted data", () => {
  const state = completedState(5);
  state.comprehensionResponses[0].condition = STUDY_CONDITIONS.find(c => c !== state.comprehensionResponses[0].condition);
  state.preferenceResponses[0].randomizedOrder.reverse();
  const audit = buildResultAssignment(state);
  assert.equal(audit.matchesNumberedSchedule, true);
  assert.equal(audit.matchesSessionPlan, false);
  assert.equal(audit.issues.length, 2);
  assert.equal(audit.observed.comprehension[0].condition, state.comprehensionResponses[0].condition);
});

test("first playback sequence is recorded separately from the scheduled order", () => {
  const state = completedState(2);
  state.testMode = false;
  for (const trial of state.preferenceResponses) {
    trial.playbackEvents = trial.randomizedOrder.map(({ label, condition }, i) => ({
      label, condition, playedAt: "2026-12-21T12:00:00Z", playNumber: 1,
      eventSequence: i + 1, isReplay: false
    }));
    trial.playbackEvents.splice(1, 0, {...trial.playbackEvents[0], isReplay: true});
  }
  const audit = buildResultAssignment(state);
  assert.deepEqual(audit.issues, []);
  state.preferenceResponses[0].playbackEvents[0].eventSequence = 5;
  assert.match(buildResultAssignment(state).issues.join(" "), /first plays differ/);
});

test("save endpoint retains the complete state and returns the same receipt on retry", async () => {
  const state = completedState(1);
  const [status, first] = await save(state);
  assert.equal(status, 200);
  assert.equal(first.alreadySaved, false);
  const saved = records.get(first.documentId);
  assert.equal(saved.storageVersion, 2);
  assert.equal(saved.assignment.matchesSessionPlan, true);
  for (const key of Object.keys(state)) assert.deepEqual(saved[key], state[key]);
  const [retryStatus, retry] = await save(state);
  assert.equal(retryStatus, 200);
  assert.equal(retry.alreadySaved, true);
  assert.equal(retry.documentId, first.documentId);
  assert.equal(records.size, 1);
  state.practiceResponse = "changed after save";
  const [conflict] = await save(state);
  assert.equal(conflict, 409);
  assert.equal(records.size, 1);
  assert.notEqual(saved.practiceResponse, state.practiceResponse);
  assert.equal(hashState({a: 1, b: [2,3]}), hashState({b: [2,3], a: 1}));
  assert.notEqual(hashState([2,3]), hashState([3,2]));
});

test("old timestamp-based results are not duplicated or overwritten", async () => {
  const state = completedState(7);
  records.set("legacy-result", { ...state, participantId: "P07", serverSubmittedAt: "old" });
  const [status, receipt] = await save(state);
  assert.equal(status, 200);
  assert.equal(receipt.documentId, "legacy-result");
  assert.equal(receipt.alreadySaved, true);
  assert.equal(receipt.savedAt, "old");
  assert.equal(records.get("legacy-result").storageVersion, undefined);
});

test("invalid or unfinished sessions are rejected; distinct sessions retain separate records", async () => {
  const state = completedState(10);
  assert.equal((await save({ ...state, sessionId: "" }))[0], 400);
  assert.equal((await save({ ...state, phase: "comprehension" }))[0], 400);
  assert.equal((await save({ ...state, consent: { accepted: false } }))[0], 400);
  const [, a] = await save(completedState(10, "separate-session-a"));
  const [, b] = await save(completedState(10, "separate-session-b"));
  assert.notEqual(a.documentId, b.documentId);
});

test("all five original subjective ratings retain their numeric scores and labels through result storage", async () => {
  const state = completedState(4, "subjective-feedback-regression");
  const experience = ["Not at all", "Slightly", "Moderately", "Very", "Extremely well"];
  const workload = ["Very low", "Low", "Moderate", "High", "Very high"];
  const response = (value, labels) => ({ value, label: labels[value - 1] });
  state.comprehensionResponses.forEach((trial, index) => {
    const score = offset => (index + offset) % 5 + 1;
    trial.ratings = {
      overallSceneClarity: response(score(0), experience),
      spatialRelationsConfidence: response(score(1), experience),
      contentComprehension: response(score(2), experience)
    };
    trial.workload = {
      mentalDemand: response(score(3), workload),
      frustration: response(score(4), workload)
    };
  });
  const [status, receipt] = await save(state);
  assert.equal(status, 200);
  const saved = records.get(receipt.documentId);
  assert.equal(saved.responseSummary.comprehensionCount, 21);
  assert.equal(saved.responseSummary.preferenceCount, 3);
  assert.equal(saved.responseSummary.hasPerImageWorkload, true);
  assert.deepEqual(saved.comprehensionResponses, state.comprehensionResponses);
  assert.deepEqual(saved.preferenceResponses, state.preferenceResponses);
  assert.deepEqual(saved.interviewResponses, state.interviewResponses);
  assert.equal(saved.comprehensionResponses.flatMap(trial => [
    ...Object.values(trial.ratings), ...Object.values(trial.workload)
  ]).length, 105);
});
