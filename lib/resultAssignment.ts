import { assignedGroup, participantCode, STUDY_CONDITIONS } from "@/lib/config";
import {
  createPreferencePlan,
  createRandomizedComprehensionOrder,
  createStimulusTrialId,
  getConditionForStimulus,
  stimuli
} from "@/lib/stimuli";
import type { StudyState } from "@/types/study";

const stimulusByTrialId = new Map(stimuli.map(item => [createStimulusTrialId(item), item]));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Snapshot the stored session plan and compare it with the responses actually submitted. */
export function buildResultAssignment(state: StudyState) {
  const participantId = participantCode(state.participant.participantId) ?? null;
  const sequenceGroup = state.participant.sequenceGroup;
  const comprehension = state.comprehensionOrder.map((trialId, i) => {
    const stimulus = stimulusByTrialId.get(trialId);
    return {
      trialIndex: i + 1,
      trialId,
      artworkNumber: stimulus?.rowIndex ?? null,
      imageSet: stimulus?.imageSet ?? null,
      condition: stimulus?.role === "comprehension"
        ? getConditionForStimulus(sequenceGroup, stimulus)
        : null
    };
  });
  const preference = state.preferencePlan.map(({ trialId, conditions }, i) => ({
    trialIndex: i + 1,
    trialId,
    artworkNumber: stimulusByTrialId.get(trialId)?.rowIndex ?? null,
    descriptionOrder: conditions.map((condition, position) => ({
      label: ["A", "B", "C"][position],
      displayPosition: position + 1,
      condition
    }))
  }));

  const actualComprehension = state.comprehensionResponses.map(response => ({
    trialIndex: response.trialIndex,
    trialId: response.trialId,
    artworkNumber: response.rowIndex,
    condition: response.condition
  }));
  const actualPreference = state.preferenceResponses.map(response => ({
    trialIndex: response.trialIndex,
    trialId: response.trialId,
    artworkNumber: response.rowIndex,
    descriptionOrder: response.randomizedOrder.map(({ label, displayPosition, condition }) => ({
      label, displayPosition, condition
    })),
    // Record observed first plays separately from the assigned A/B/C presentation order.
    firstPlaybackOrder: response.playbackEvents
      .filter(event => !event.isReplay)
      .sort((a, b) => a.eventSequence - b.eventSequence)
      .filter((event, index, events) => events.findIndex(first => first.label === event.label) === index)
      .map(({ label, condition }) => ({ label, condition }))
  }));

  const matchesNumberedSchedule = participantId === null ? null :
    sequenceGroup === assignedGroup(participantId) &&
    same(state.comprehensionOrder, createRandomizedComprehensionOrder(participantId)) &&
    same(state.preferencePlan, createPreferencePlan(participantId));

  const issues: string[] = [];
  if (matchesNumberedSchedule === false) issues.push("Saved plan differs from the numbered participant schedule.");
  if (!same(actualComprehension, comprehension.map(({ imageSet, ...trial }) => trial))) {
    issues.push("Submitted comprehension trials differ from the saved session plan.");
  }
  if (!same(actualPreference.map(({ firstPlaybackOrder, ...trial }) => trial), preference)) {
    issues.push("Submitted preference trials or description mappings differ from the saved session plan.");
  }
  if (comprehension.length !== 21 || new Set(comprehension.map(trial => trial.trialId)).size !== 21 ||
      preference.length !== 3 || new Set(preference.map(trial => trial.trialId)).size !== 3 ||
      STUDY_CONDITIONS.some(condition => comprehension.filter(trial => trial.condition === condition).length !== 7)) {
    issues.push("Session plan does not have the expected balanced 21 comprehension and 3 preference trials.");
  }
  if (!state.testMode && actualPreference.some(trial => !same(
    trial.firstPlaybackOrder, trial.descriptionOrder.map(({ label, condition }) => ({ label, condition }))
  ))) {
    issues.push("Observed preference first plays differ from the assigned presentation order.");
  }

  if (!state.testMode) {
    const playbackAttempts = [
      ...state.comprehensionResponses.flatMap(response => response.audioPlayEvents),
      ...state.preferenceResponses.flatMap(response => response.playbackEvents)
    ];
    const manual = playbackAttempts.filter(event => event.completionSource === "researcher-confirmed").length;
    const interrupted = playbackAttempts.filter(event => event.outcome && event.outcome !== "completed").length;
    if (manual) issues.push(`${manual} audio attempt(s) required researcher confirmation of listening completion.`);
    if (interrupted) issues.push(`${interrupted} audio attempt(s) were interrupted, failed, or unconfirmed. Review playback logs.`);
  }

  return {
    scheduleVersion: "2026-12-numbered-v1",
    participantNumber: participantId ? Number(participantId.slice(1)) : null,
    sequenceGroup,
    matchesNumberedSchedule,
    planned: { comprehension, preference },
    observed: { comprehension: actualComprehension, preference: actualPreference },
    matchesSessionPlan: !issues.some(issue => issue.startsWith("Submitted")),
    issues
  };
}
