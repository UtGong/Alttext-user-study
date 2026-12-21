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


// Preserve manual assignment for additional participants and researcher test IDs.
export function assignedGroup(id: string): SequenceGroup | undefined {
  const code = /^P(0?[1-9]|10)$/i.exec(id.trim());
  if (!code) return undefined;
  const number = Number(code[1]);
  return number <= 4 ? "A" : number <= 7 ? "B" : "C";
}
