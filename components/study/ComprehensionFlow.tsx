"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AccessibleButton } from "@/components/AccessibleButton";
import { AudioDescriptionPlayer } from "@/components/AudioDescriptionPlayer";
import { FeedbackRatingGroup, type FeedbackMode } from "@/components/FeedbackRatingGroup";
import { ProgressIndicator } from "@/components/ProgressIndicator";
import { QuestionAudioButton } from "@/components/QuestionAudioButton";
import { RadioGroup } from "@/components/RadioGroup";
import { SpeechAnswerInput } from "@/components/SpeechAnswerInput";
import { StimulusImageToggle } from "@/components/StimulusImageToggle";
import { calculateSpatialAccuracy } from "@/lib/scoring";
import { stopSpeech } from "@/lib/audio";
import { createStimulusTrialId, getComprehensionStimuli, getComprehensionStimulus, getConditionForStimulus, getDescriptionForStimulus, preferenceStimuli } from "@/lib/stimuli";
import { LikertResponse, OrderedAudioPlayEvent, SpatialAnswer, StudyState } from "@/types/study";

type Props = { state: StudyState; updateState: (patch: Partial<StudyState>) => void; feedbackMode: FeedbackMode; onFeedbackModeChange: (mode: FeedbackMode) => void };

const agreementLabels = ["Not at all", "Slightly", "Moderately", "Very", "Extremely well"];
const workloadLabels = ["Very low", "Low", "Moderate", "High", "Very high"];
const recallPrompt = "Describe the scene in your own words. Mention what you remember, including the people or objects present, and how they were arranged in relation to each other.";
const ratingQuestions = {
  overallSceneClarity: "I could picture the overall scene in my mind.",
  spatialRelationsConfidence: "I could identify the spatial relationships among the described elements.",
  contentComprehension: "The description gave me enough information about where things were in the image."
};
const workloadQuestions = {
  mentalDemand: "How mentally demanding was it to understand this image description?",
  frustration: "How frustrated did you feel while understanding this image description?"
};
const likert = (value: number | null, labels: string[]): LikertResponse | null => value === null ? null : ({ value, label: labels[value - 1] });

export function ComprehensionFlow({ state, updateState, feedbackMode, onFeedbackModeChange }: Props) {
  const studyMode = state.studyMode;
  const activeStimuli = getComprehensionStimuli();
  const stimulus = getComprehensionStimulus(state.comprehensionOrder, state.comprehensionIndex);
  const condition = getConditionForStimulus(state.participant.sequenceGroup, stimulus);
  const descriptionText = getDescriptionForStimulus(state.participant.sequenceGroup, stimulus);
  const trialId = createStimulusTrialId(stimulus);
  const baselineSpatialExpressionCount = stimulus.descriptionMetrics?.baseline?.spatialExpressionCount ?? null;
  const spatialSpatialExpressionCount = stimulus.descriptionMetrics?.spatial?.spatialExpressionCount ?? null;
  const spatialKendallTau = stimulus.descriptionMetrics?.spatial?.kendallTau ?? null;
  const spatialExpressionCount = stimulus.descriptionMetrics?.[condition]?.spatialExpressionCount ?? null;
  const presentedKendallTau = stimulus.descriptionMetrics?.[condition]?.kendallTau ?? null;
  const questions = stimulus.spatialQuestions ?? [];
  const [played, setPlayed] = useState(state.testMode);
  const [audioCompleted, setAudioCompleted] = useState(state.testMode);
  const [playEvents, setPlayEvents] = useState<OrderedAudioPlayEvent[]>([]);
  const [freeRecall, setFreeRecall] = useState("");
  const [spatialAnswers, setSpatialAnswers] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState({ overallSceneClarity: null as number | null, spatialRelationsConfidence: null as number | null, contentComprehension: null as number | null });
  const [workload, setWorkload] = useState({ mentalDemand: null as number | null, frustration: null as number | null });
  const [startedAt] = useState(new Date().toISOString());
  const [audioStartedAt, setAudioStartedAt] = useState<string>();
  const [audioEndedAt, setAudioEndedAt] = useState<string>();
  const [blockedSaveAttempts, setBlockedSaveAttempts] = useState(0);
  const validationSummaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (blockedSaveAttempts > 0) validationSummaryRef.current?.focus();
  }, [blockedSaveAttempts]);

  const missingRequirements = [
    ...(!played || !audioCompleted ? ["Complete the audio description or ask the researcher to confirm listening."] : []),
    ...(!freeRecall.trim() ? ["Scene recall"] : []),
    ...questions.filter(q => !spatialAnswers[q.id]).map(q => q.question),
    ...Object.entries(ratings).filter(([, value]) => value === null).map(([key]) => ratingQuestions[key as keyof typeof ratingQuestions]),
    ...Object.entries(workload).filter(([, value]) => value === null).map(([key]) => workloadQuestions[key as keyof typeof workloadQuestions])
  ];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!state.testMode && missingRequirements.length) {
      setBlockedSaveAttempts(count => count + 1);
      return;
    }
    stopSpeech();
    const submittedAt = new Date().toISOString();
    const finalSteps = { singlePage: { startedAt, completedAt: submittedAt, responseTimeMs: Date.parse(submittedAt) - Date.parse(startedAt) } };
    const answers: SpatialAnswer[] = questions.map((q) => {
      const answer = spatialAnswers[q.id] ?? "";
      const isUncertain = answer === "Not sure";
      return { questionId: q.id, frameOfReference: q.frameOfReference, objectFocus: q.objectFocus ?? "unclassified", question: q.question, answer, correctAnswer: q.correctAnswer ?? null, isCorrect: q.correctAnswer && !isUncertain ? answer === q.correctAnswer : null, isUncertain, requiresManualCoding: Boolean(q.requiresManualCoding) };
    });
    const accuracy = calculateSpatialAccuracy(answers);
    const next = state.comprehensionIndex + 1;
    updateState({
      comprehensionResponses: [...state.comprehensionResponses, {
        participantId: state.participant.participantId, sessionId: state.sessionId, trialId, studyMode,
        sequenceGroup: state.participant.sequenceGroup, selectedConditions: state.selectedConditions, testMode: state.testMode,
        selectedAudioSpeed: state.selectedAudioSpeed, selectedVoiceURI: state.selectedVoiceURI, trialIndex: next, randomizedDisplayPosition: next,
        imageId: stimulus.uuid, imageFilename: stimulus.imageFilename, uuid: stimulus.uuid, rowIndex: stimulus.rowIndex, complexityLevel: stimulus.complexityLevel, complexityScore: stimulus.complexityScore ?? null,
        role: "comprehension", imageSet: stimulus.imageSet,
        pilotIndex: stimulus.pilotIndex ?? null, condition, descriptionText,
        baselineSpatialExpressionCount, spatialSpatialExpressionCount, spatialKendallTau,
        spatialExpressionCount, presentedKendallTau,
        presentedWordCount: stimulus.descriptionMetrics?.[condition]?.wordCount ?? null,
        replayCount: playEvents.filter(event => event.isReplay).length, replayed: playEvents.some(event => event.isReplay),
        audioPlayEvents: playEvents.map(event => event.outcome ? event : { ...event, outcome: "interrupted", settledAt: submittedAt }), startedAt, audioStartedAt, audioEndedAt, submittedAt,
        responseTimeMs: Date.parse(submittedAt) - Date.parse(startedAt),
        freeRecallQuestion: recallPrompt, freeRecall, spatialAnswers: answers,
        spatialAccuracyScore: accuracy.overall.correct,
        spatialEligibleQuestionCount: accuracy.overall.eligible,
        spatialAccuracyProportion: accuracy.overall.proportion,
        intrinsicAccuracy: accuracy.intrinsic, absoluteAccuracy: accuracy.absolute,
        ratings: { overallSceneClarity: likert(ratings.overallSceneClarity, agreementLabels), spatialRelationsConfidence: likert(ratings.spatialRelationsConfidence, agreementLabels), contentComprehension: likert(ratings.contentComprehension, agreementLabels) }, ratingQuestions,
        workload: { mentalDemand: likert(workload.mentalDemand, workloadLabels), frustration: likert(workload.frustration, workloadLabels) }, workloadQuestions, stepTimestamps: finalSteps
      }],
      comprehensionIndex: next,
      phase: next >= activeStimuli.length
        ? (preferenceStimuli.length ? "preference" : "interview")
        : "comprehension"
    });
  }

  const required = !state.testMode;
  return <form className="panel" onSubmit={submit} noValidate>
    <ProgressIndicator label="Comprehension trial" current={state.comprehensionIndex + 1} total={activeStimuli.length} />
    <h2>Comprehension Trial {state.comprehensionIndex + 1}</h2>
    {state.testMode && (
      <div className="button-row">
        <p className="warning">TEST MODE: required responses and audio playback can be skipped.</p>
        <AccessibleButton type="submit" variant="secondary">Skip trial / continue</AccessibleButton>
      </div>
    )}

    <AudioDescriptionPlayer description={descriptionText} speed={state.selectedAudioSpeed} voiceURI={state.selectedVoiceURI} mode="trial" label="description" maxReplays={1}
      onPlayed={() => { setPlayed(true); setAudioStartedAt(new Date().toISOString()); }} onPlaybackEvent={(event) => setPlayEvents((current) => [...current, { ...event, eventSequence: current.length + 1 }])}
      onPlaybackSettled={(event) => setPlayEvents(current => current.map(attempt => attempt.playNumber === event.playNumber ? { ...attempt, ...event } : attempt))}
      onEnded={() => { setAudioCompleted(true); setAudioEndedAt(new Date().toISOString()); }} />

      <section className="question-card"><h3>Scene recall</h3><div className="field-label"><label htmlFor="free-recall">{recallPrompt}</label><QuestionAudioButton text={recallPrompt} speed={state.selectedAudioSpeed} voiceURI={state.selectedVoiceURI} /><SpeechAnswerInput id="free-recall" required={required} rows={6} value={freeRecall} onChange={setFreeRecall} /></div></section>

      <section className="question-card"><h3>Spatial relations</h3>{questions.map((q, i) => <RadioGroup key={q.id} legend={`${i + 1}. ${q.question}`} name={q.id} value={spatialAnswers[q.id] ?? ""} onChange={(value) => setSpatialAnswers((v) => ({ ...v, [q.id]: value }))} options={[...q.options, ...(q.options.includes("Not sure") ? [] : ["Not sure"])].map((x) => ({ value: x, label: x }))} required={required} audioSpeed={state.selectedAudioSpeed} voiceURI={state.selectedVoiceURI} />)}</section>

      <section className="question-card subjective-feedback" aria-labelledby="feedback-title">
        <h3 id="feedback-title">Subjective feedback</h3>
        <fieldset className="feedback-mode">
          <legend className="sr-only">Feedback navigation mode</legend>
          <label><input type="radio" name="feedbackMode" value="researcher-led" checked={feedbackMode === "researcher-led"} onChange={() => onFeedbackModeChange("researcher-led")} /> Researcher-led</label>
          <label><input type="radio" name="feedbackMode" value="self-guided" checked={feedbackMode === "self-guided"} onChange={() => onFeedbackModeChange("self-guided")} /> Self-guided</label>
        </fieldset>
        <p className="feedback-instructions">{feedbackMode === "researcher-led"
          ? "Read the scale once per section, then ask each question and select the participant’s response."
          : "Listen to the response scale when needed, then answer each question with a number from 1 to 5."}</p>
        <FeedbackRatingGroup
          title="Experience"
          items={(Object.keys(ratingQuestions) as (keyof typeof ratingQuestions)[]).map(name => ({
            name, question: ratingQuestions[name], value: ratings[name],
            onChange: score => setRatings(current => ({ ...current, [name]: score }))
          }))}
          labels={agreementLabels}
          mode={feedbackMode}
          required={required}
          audioSpeed={state.selectedAudioSpeed}
          voiceURI={state.selectedVoiceURI}
        />
        <FeedbackRatingGroup
          title="Workload"
          items={(Object.keys(workloadQuestions) as (keyof typeof workloadQuestions)[]).map(name => ({
            name, question: workloadQuestions[name], value: workload[name],
            onChange: score => setWorkload(current => ({ ...current, [name]: score }))
          }))}
          labels={workloadLabels}
          mode={feedbackMode}
          required={required}
          audioSpeed={state.selectedAudioSpeed}
          voiceURI={state.selectedVoiceURI}
        />
      </section>

      <StimulusImageToggle imageFilename={stimulus.imageFilename} imageUrl={stimulus.imageUrl} />
      {required && blockedSaveAttempts > 0 && missingRequirements.length > 0 && (
        <div
          className="help-text"
          ref={validationSummaryRef}
          tabIndex={-1}
          role="region"
          aria-labelledby="missing-responses-heading"
          aria-describedby="missing-responses-list"
        >
          <p id="missing-responses-heading" className="warning">Please complete the following before continuing:</p>
          <ul id="missing-responses-list">{missingRequirements.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      )}
      <AccessibleButton type="submit">Save and continue</AccessibleButton>
  </form>;
}
