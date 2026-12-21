import { createHash } from "node:crypto";

// Sort object keys for comparison while preserving all array ordering.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => [key, canonical(entry)]));
  }
  return value;
}

export function hashState(state: unknown): string {
  return createHash("sha256").update(JSON.stringify(canonical(state))).digest("hex");
}

export function resultDocumentId(participantId: string, sessionId: string, testMode: boolean): string {
  return `${testMode ? "test_" : ""}${participantId}_${hashState(sessionId).slice(0, 32)}`;
}
