import participantSchedules from "@/data/participantSchedules.json";
import { Condition, ImageSet, SequenceGroup } from "@/types/study";

export const AUDIO_SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export const CONDITION_LABELS: Record<Condition, string> = {
  baseline: "No order",
  spatial: "Spatial (Depth)",
  spatial2d: "Spatial (2D)"
};

type ComprehensionSet = Exclude<ImageSet, "preference" | "pilot">;

export const LATIN_SQUARE: Record<SequenceGroup, Record<ComprehensionSet, 0 | 1 | 2>> = {
  A: { set1: 0, set2: 1, set3: 2 },
  B: { set1: 1, set2: 2, set3: 0 },
  C: { set1: 2, set2: 0, set3: 1 }
};

export const STUDY_CONDITIONS: Condition[] = ["baseline", "spatial2d", "spatial"];

export const STORAGE_KEY = "blv-user-study-state-final-v15";
export const STUDY_SCHEMA_VERSION = 15 as const;
export const CONSENT_VERSION = "2026-08-12";

export function participantCode(input: string): keyof typeof participantSchedules | undefined {
  const match = /^P?(0?[1-9]|10)$/i.exec(input.trim());
  if (!match) return undefined;
  const code = "P" + match[1].padStart(2, "0");
  return Object.hasOwn(participantSchedules, code)
    ? code as keyof typeof participantSchedules
    : undefined;
}

export function assignedGroup(input: string): SequenceGroup | undefined {
  const code = participantCode(input);
  return code ? participantSchedules[code].group as SequenceGroup : undefined;
}


/** The reserved test ID works from normal setup, as well as explicit test mode. */
export function resolveParticipantSetup(
  input: string,
  explicitTestMode: boolean,
  sequenceGroup: SequenceGroup
): { participantId: string; sequenceGroup: SequenceGroup; testMode: boolean } | undefined {
  const trimmed = input.trim();
  const reservedTest = trimmed.toLowerCase() === "test";
  const code = participantCode(trimmed);
  const testMode = explicitTestMode || reservedTest;
  if (!code && (!testMode || !trimmed)) return undefined;

  return {
    participantId: reservedTest ? "test" : code ?? trimmed,
    sequenceGroup: assignedGroup(trimmed) ?? sequenceGroup,
    testMode
  };
}
