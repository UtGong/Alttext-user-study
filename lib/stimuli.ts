import rawStimuli from "@/data/stimuli.json";
import participantSchedules from "@/data/participantSchedules.json";
import { LATIN_SQUARE, participantCode, STUDY_CONDITIONS } from "@/lib/config";
import { Condition, ImageSet, SequenceGroup, Stimulus } from "@/types/study";

export const stimuli = rawStimuli as Stimulus[];

export const mainComprehensionStimuli = stimuli
  .filter((stimulus) => stimulus.role === "comprehension")
  .sort((a, b) => a.rowIndex - b.rowIndex);

export const preferenceStimuli = stimuli
  .filter((stimulus) => stimulus.role === "preference" && stimulus.imageSet === "preference");

export function createStimulusTrialId(stimulus: Stimulus): string {
  const base = `${stimulus.role}:${stimulus.imageSet}:${stimulus.uuid}`;
  return stimulus.role === "pilot" ? `${base}:pilot-${stimulus.pilotIndex}` : base;
}

export function getComprehensionStimuli(): Stimulus[] {
  return mainComprehensionStimuli;
}

// Numbered participants use a pre-randomized schedule. Test IDs can still shuffle freely.
export function createRandomizedComprehensionOrder(participantId: string): string[] {
  const code = participantCode(participantId);
  if (code) {
    return participantSchedules[code].comprehension.map(number => {
      const stimulus = mainComprehensionStimuli.find(item => item.rowIndex === number);
      if (!stimulus) throw new Error("Unknown comprehension artwork " + number);
      return createStimulusTrialId(stimulus);
    });
  }
  const order = getComprehensionStimuli().map(createStimulusTrialId);

  for (let index = order.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
  }

  return order;
}

export function getComprehensionStimulus(
  order: string[],
  index: number
): Stimulus {
  const activeStimuli = getComprehensionStimuli();
  const trialId = order[index];
  return (
    activeStimuli.find((stimulus) => createStimulusTrialId(stimulus) === trialId) ??
    activeStimuli[index]
  );
}

export function getPreferenceConditions(stimulus: Stimulus): Condition[] {
  if (
    stimulus.role !== "preference" ||
    stimulus.imageSet !== "preference"
  ) {
    throw new Error(`Preference stimulus ${createStimulusTrialId(stimulus)} has invalid preferenceConditions.`);
  }

  return [...STUDY_CONDITIONS];
}

export function getConditionForStimulus(sequenceGroup: SequenceGroup, stimulus: Stimulus): Condition {
  if (stimulus.imageSet === "preference") {
    throw new Error("Preference stimuli do not have an assigned comprehension condition.");
  }

  return STUDY_CONDITIONS[LATIN_SQUARE[sequenceGroup][stimulus.imageSet as Exclude<ImageSet, "preference" | "pilot">]];
}

export function getDescriptionForStimulus(sequenceGroup: SequenceGroup, stimulus: Stimulus): string {
  const condition = getConditionForStimulus(sequenceGroup, stimulus);
  return stimulus.descriptions[condition];
}


function shuffled<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Shuffle artworks independently of a Latin square of blinded listening positions.
export function createPreferencePlan(participantId: string) {
  const code = participantCode(participantId);
  if (code) {
    return participantSchedules[code].preference.map(({ artwork, conditions }) => {
      const stimulus = preferenceStimuli.find(item => item.rowIndex === artwork);
      if (!stimulus || conditions.length !== STUDY_CONDITIONS.length ||
          !STUDY_CONDITIONS.every(condition => conditions.includes(condition))) {
        throw new Error("Invalid preference schedule for " + code);
      }
      return { trialId: createStimulusTrialId(stimulus), conditions: [...conditions] as Condition[] };
    });
  }
  const order = shuffled([...STUDY_CONDITIONS]);
  const offsets = shuffled([0, 1, 2]);
  return shuffled(preferenceStimuli).map((stimulus, i) => ({
    trialId: createStimulusTrialId(stimulus),
    conditions: order.map((_, j) => order[(j + offsets[i]) % order.length])
  }));
}

export function getPreferenceStimulus(trialId: string) {
  const stimulus = preferenceStimuli.find(item => createStimulusTrialId(item) === trialId);
  if (!stimulus) throw new Error("Unknown preference artwork.");
  return stimulus;
}
