"use client";

import { FormEvent, useMemo, useState } from "react";
import { stopSpeech } from "@/lib/audio";
import { AccessibleButton } from "@/components/AccessibleButton";
import { AudioDescriptionPlayer } from "@/components/AudioDescriptionPlayer";
import { ProgressIndicator } from "@/components/ProgressIndicator";
import { QuestionAudioButton } from "@/components/QuestionAudioButton";
import { RadioGroup } from "@/components/RadioGroup";
import { SpeechAnswerInput } from "@/components/SpeechAnswerInput";
import { StimulusImageToggle } from "@/components/StimulusImageToggle";
import { createStimulusTrialId, getPreferenceStimulus, preferenceStimuli } from "@/lib/stimuli";
import {
  DescriptionLabel,
  PreferenceChoice,
  PreferencePlaybackEvent,
  PreferenceRanking,
  PreferenceResponse,
  StudyState
} from "@/types/study";

type Props = {
  state: StudyState;
  updateState: (patch: Partial<StudyState>) => void;
};

const rankingQuestion = "Which description communicates the spatial arrangement more clearly?";
const explanationQuestion = "What made the spatial arrangement clearer, or why did you have no preference?";

export function PreferenceFlow({ state, updateState }: Props) {
  const plan = state.preferencePlan[state.preferenceIndex];
  const stimulus = getPreferenceStimulus(plan.trialId);

  const randomizedOrder = useMemo(
    () =>
      plan.conditions.map((condition, index) => ({
        label: ["A", "B", "C"][index] as DescriptionLabel,
        displayPosition: index + 1,
        condition,
        descriptionText: stimulus.descriptions[condition],
        spatialExpressionCount: stimulus.descriptionMetrics?.[condition]?.spatialExpressionCount ?? null,
        kendallTau: stimulus.descriptionMetrics?.[condition]?.kendallTau ?? null,
        wordCount: stimulus.descriptionMetrics?.[condition]?.wordCount ?? null
      })),
    [stimulus, plan]
  );

  const [playbackEvents, setPlaybackEvents] = useState<PreferencePlaybackEvent[]>([]);
  const [replayCounts, setReplayCounts] = useState<Record<DescriptionLabel, number>>({ A: 0, B: 0, C: 0 });
  const [choice, setChoice] = useState<PreferenceChoice | "">("");
  const [secondChoice, setSecondChoice] = useState<DescriptionLabel | "">("");
  const [startedAt] = useState(new Date().toISOString());
  const [explanation, setExplanation] = useState("");

  const complete = Boolean(choice) && (choice === "none" || Boolean(secondChoice)) && Boolean(explanation.trim());
  const [completed, setCompleted] = useState<DescriptionLabel[]>([]);
  const allDescriptionsPlayed = ["A", "B", "C"].every((label) =>
    completed.includes(label as DescriptionLabel)
  );

  function submit(event: FormEvent) {
    event.preventDefault();

    if (!state.testMode && (!allDescriptionsPlayed || !complete)) return;

    stopSpeech();
    const submittedAt = new Date().toISOString();
    const preferenceChoice: PreferenceChoice = choice || "none";
    const remainingLabel = (["A", "B", "C"] as DescriptionLabel[]).find(
      (label) => label !== preferenceChoice && label !== secondChoice
    ) ?? "";
    const ranking: PreferenceRanking = preferenceChoice === "none"
      ? { first: "", second: "", third: "" }
      : { first: preferenceChoice, second: secondChoice, third: remainingLabel };
    const preferredCondition = preferenceChoice === "none"
      ? "none"
      : randomizedOrder.find((item) => item.label === preferenceChoice)?.condition ?? "none";
    const response: PreferenceResponse = {
      participantId: state.participant.participantId,
      sessionId: state.sessionId,
      trialId: createStimulusTrialId(stimulus),
      studyMode: "full-study",
      sequenceGroup: state.participant.sequenceGroup,
      selectedConditions: state.selectedConditions,
      testMode: state.testMode,
      selectedAudioSpeed: state.selectedAudioSpeed,
      selectedVoiceURI: state.selectedVoiceURI,
      trialIndex: state.preferenceIndex + 1,
      imageId: stimulus.uuid,
      imageFilename: stimulus.imageFilename,
      uuid: stimulus.uuid,
      role: "preference",
      imageSet: "preference",
      rowIndex: stimulus.rowIndex,
      complexityLevel: stimulus.complexityLevel,
      complexityScore: stimulus.complexityScore ?? null,
      randomizedOrder,
      baselineSpatialExpressionCount: stimulus.descriptionMetrics?.baseline?.spatialExpressionCount ?? null,
      spatialSpatialExpressionCount: stimulus.descriptionMetrics?.spatial?.spatialExpressionCount ?? null,
      spatialKendallTau: stimulus.descriptionMetrics?.spatial?.kendallTau ?? null,
      playbackEvents: playbackEvents.map(event => event.outcome ? event : { ...event, outcome: "interrupted", settledAt: submittedAt }),
      replayCounts,
      preferenceChoice,
      preferenceResponse: preferenceChoice === "none" ? "No preference" : `Description ${preferenceChoice}`,
      bestChoice: preferenceChoice,
      preferredCondition,
      rankingQuestion,
      ranking,
      explanationQuestion,
      explanation,
      startedAt,
      responseTimeMs: Date.parse(submittedAt) - Date.parse(startedAt),
      submittedAt
    };

    const next = state.preferenceIndex + 1;

    updateState({
      preferenceResponses: [...state.preferenceResponses, response],
      preferenceIndex: next,
      phase: next >= preferenceStimuli.length ? "interview" : "preference"
    });
  }

  return (
    <form className="panel" onSubmit={submit} noValidate={state.testMode}>
      <ProgressIndicator
        label="Preference trial"
        current={state.preferenceIndex + 1}
        total={preferenceStimuli.length}
      />

      <h2>Preference Trial {state.preferenceIndex + 1}</h2>
      <StimulusImageToggle
        imageFilename={stimulus.imageFilename}
        imageUrl={stimulus.imageUrl}
      />
      <p>
        Listen to A, B, and C in order. You can replay each description as needed.
      </p>

      {state.testMode && (
        <div className="button-row">
          <p className="warning">TEST MODE: responses and audio playback can be skipped.</p>
          <AccessibleButton type="submit" variant="secondary">Skip trial / continue</AccessibleButton>
        </div>
      )}

      {randomizedOrder.map((item) => (
        <section
          key={item.label}
          className="preference-description-card"
          aria-labelledby={`preference-description-${item.label}`}
        >
          <h3 id={`preference-description-${item.label}`}>Description {item.label}</h3>

          <AudioDescriptionPlayer
            description={item.descriptionText}
            speed={state.selectedAudioSpeed}
            voiceURI={state.selectedVoiceURI}
            mode="preference"
            label={`Description ${item.label}`}
            embedded
            locked={!state.testMode && !randomizedOrder.slice(0, item.displayPosition - 1).every(previous => completed.includes(previous.label))}
            onEnded={() => setCompleted(current => current.includes(item.label) ? current : [...current, item.label])}
            onReplay={() =>
              setReplayCounts((current) => ({
                ...current,
                [item.label]: current[item.label] + 1
              }))
            }
            onPlaybackEvent={(event) =>
              setPlaybackEvents((current) => [
                ...current,
                {
                  ...event,
                  eventSequence: current.length + 1,
                  label: item.label,
                  condition: item.condition
                }
              ])
            }
            onPlaybackSettled={(event) => setPlaybackEvents(current => current.map(attempt =>
              attempt.label === item.label && attempt.playNumber === event.playNumber
                ? { ...attempt, ...event }
                : attempt
            ))}
          />
        </section>
      ))}

      <section className="question-card">
        <h3>Preference</h3>
        <p>
          Play descriptions A, B, and C, then choose which one communicates the spatial
          arrangement most clearly. All three must be played before the response is saved.
        </p>
        <RadioGroup
          legend={rankingQuestion}
          name="preferred-description"
          options={[
            { value: "A", label: "Description A", aliases: ["A"] },
            { value: "B", label: "Description B", aliases: ["B"] },
            { value: "C", label: "Description C", aliases: ["C"] },
            { value: "none", label: "No preference", aliases: ["none", "no preference", "equal"] }
          ]}
          value={choice}
          onChange={(value) => {
            const nextChoice = value as PreferenceChoice;
            setChoice(nextChoice);
            if (nextChoice === "none" || nextChoice === secondChoice) setSecondChoice("");
          }}
          required={!state.testMode}
          audioSpeed={state.selectedAudioSpeed}
          voiceURI={state.selectedVoiceURI}
        />
        {choice && choice !== "none" && (
          <RadioGroup
            legend="Which description is your second choice?"
            name="second-choice"
            options={(["A", "B", "C"] as DescriptionLabel[])
              .filter((label) => label !== choice)
              .map((label) => ({ value: label, label: `Description ${label}`, aliases: [label] }))}
            value={secondChoice}
            onChange={(value) => setSecondChoice(value as DescriptionLabel)}
            required={!state.testMode}
            audioSpeed={state.selectedAudioSpeed}
            voiceURI={state.selectedVoiceURI}
          />
        )}
        {!allDescriptionsPlayed && !state.testMode && (
          <p className="help-text" role="status">
            Listen to all three descriptions before submitting your response.
          </p>
        )}

      </section>

      <section className="question-card">
        <h3>Reason for preference</h3>
        <div className="field-label">
          <label htmlFor="ranking-explanation">{explanationQuestion}</label>
          <QuestionAudioButton
            text={explanationQuestion}
            speed={state.selectedAudioSpeed}
            voiceURI={state.selectedVoiceURI}
          />
          <SpeechAnswerInput
            id="ranking-explanation"
            required={!state.testMode}
            rows={5}
            value={explanation}
            onChange={setExplanation}
          />
        </div>
      </section>

      {!state.testMode && (!allDescriptionsPlayed || !complete) && (
        <div className="help-text" role="status" aria-live="polite">
          <p>Before you can save your preference, complete:</p>
          <ul>
            {!allDescriptionsPlayed && <li>Listen to all three descriptions or ask the researcher to confirm listening.</li>}
            {!choice && <li>Choose a preferred description or No preference.</li>}
            {choice && choice !== "none" && !secondChoice && <li>Choose a second description.</li>}
            {!explanation.trim() && <li>Reason for preference.</li>}
          </ul>
        </div>
      )}
      <AccessibleButton
        type="submit"
        disabled={!state.testMode && (!allDescriptionsPlayed || !complete)}
      >
        Save preference response
      </AccessibleButton>
    </form>
  );
}
