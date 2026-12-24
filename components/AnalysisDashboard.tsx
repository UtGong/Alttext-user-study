"use client";

import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { AccessibleButton } from "@/components/AccessibleButton";
import {
  analyzeStudyRecords,
  ANALYSIS_SESSION_KEY,
  currentStudySessions,
  GroupSummary,
  NumericSummary,
  ParticipantAnalysis,
  StudyAnalysis,
  StudyRecord
} from "@/lib/analysis";

const conditionNames = [
  { name: "baseline", label: "No Order" },
  { name: "spatial2d", label: "Spatial 2D" },
  { name: "spatial", label: "Spatial Depth" }
];
const conditionLabel = (name: string) => conditionNames.find((item) => item.name === name)?.label ?? name;
const format = (value: number | null | undefined) =>
  value == null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
const minutes = (seconds: number | null | undefined) => seconds == null ? "—" : format(seconds / 60);
const mean = (summary: NumericSummary | undefined) => format(summary?.mean);

const ratingMetrics = [
  { label: "Information sufficiency", field: "contentComprehension" },
  { label: "Scene clarity", field: "overallSceneClarity" },
  { label: "Spatial confidence", field: "spatialRelationsConfidence" },
  { label: "Mental demand", field: "mentalDemand" },
  { label: "Frustration", field: "frustration" }
] as const;

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportCurrentSummary(analysis: StudyAnalysis) {
  const group = (row: GroupSummary) => ({
    name: row.name,
    participantCount: row.participantCount,
    trialCount: row.trialCount,
    informationSufficiency: row.contentComprehension,
    sceneClarity: row.overallSceneClarity,
    spatialConfidence: row.spatialRelationsConfidence,
    mentalDemand: row.mentalDemand,
    frustration: row.frustration,
    words: row.presentedWordCount,
    spatialExpressions: row.presentedSpatialExpressionCount,
    totalReplays: row.totalReplays,
    responseTimeSeconds: row.responseTimeSeconds
  });
  return {
    generatedAt: analysis.generatedAt,
    scope: analysis.scope,
    participantCount: analysis.participantCount,
    completedTrials: analysis.overall.trialCount,
    skippedTrials: analysis.excludedComprehensionTrialCount,
    overall: group(analysis.overall),
    byCondition: analysis.byCondition.map(group),
    byTrialPosition: analysis.byTrialPosition.map(group),
    byExpressionCount: analysis.bySpatialExpressionCount.map(group),
    participants: analysis.participants.map((participant) => ({
      participantId: participant.participantId,
      byCondition: participant.byCondition.map(group),
      byTrialPosition: participant.byTrialPosition.map(group),
      skippedTrials: participant.excludedComprehensionTrials,
      interviewNotes: participant.researcherInterviewNotes,
      interviewResponses: participant.interviewResponses.filter((response) => isInterviewAnswer(response.answer)),
      preliminaryFindings: participant.researcherPreliminaryAnalysis,
      trials: participant.trialMetrics.map((row, index) => ({
        trialIndex: row.trialIndex,
        artworkNumber: row.artworkNumber,
        condition: row.condition,
        words: row.presentedWordCount,
        spatialExpressions: row.presentedSpatialExpressionCount,
        informationSufficiency: row.informationSufficiency,
        sceneClarity: row.sceneClarity,
        spatialConfidence: row.spatialConfidence,
        mentalDemand: row.mentalDemand,
        frustration: row.frustration,
        replays: row.replayCount,
        responseTimeSeconds: row.responseTimeSeconds,
        description: participant.freeRecallResponses[index]?.description ?? "",
        freeRecall: participant.freeRecallResponses[index]?.response ?? ""
      }))
    }))
  };
}

const isInterviewAnswer = (answer: string) => !!answer.trim() &&
  !/^\s*\(?\s*(?:skip(?:ped)?(?:\s+(?:this\s+)?(?:trial|question))?|n\/a|not administered)\s*\)?[.!]?\s*$/i.test(answer);

/** Display only the properties and outcomes of the description actually presented. */
function ConditionComparison({ rows }: { rows: GroupSummary[] }) {
  const conditions = conditionNames.map(({ name, label }) => ({ label, row: rows.find((item) => item.name === name) }));
  const metrics: { label: string; value: (row: GroupSummary) => string | number }[] = [
    { label: "Participants", value: (row) => row.participantCount },
    { label: "Completed trials", value: (row) => row.trialCount },
    ...ratingMetrics.map(({ label, field }) => ({ label, value: (row: GroupSummary) => mean(row[field]) })),
    { label: "Mean words", value: (row) => mean(row.presentedWordCount) },
    { label: "Mean spatial expressions", value: (row) => mean(row.presentedSpatialExpressionCount) },
    { label: "Total replays", value: (row) => row.totalReplays },
    { label: "Mean trial time (min)", value: (row) => minutes(row.responseTimeSeconds.mean) }
  ];
  return <section className="card">
    <h2>Results by ordering condition</h2>
    <p className="help-text">Ratings are descriptive means (1–5). Lower mental demand and frustration indicate less workload. Free recall is not scored automatically.</p>
    <div className="table-scroll">
      <table className="analysis-table">
        <thead><tr><th scope="col">Measure</th>{conditions.map(({ label }) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{metrics.map(({ label, value }) => <tr key={label}>
          <th scope="row">{label}</th>
          {conditions.map(({ label: condition, row }) => <td key={condition}>{row ? value(row) : "—"}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function FatigueSummary({ rows }: { rows: GroupSummary[] }) {
  return <section className="card">
    <h2>Fatigue across trials</h2>
    <div className="table-scroll">
      <table className="analysis-table">
        <thead><tr><th scope="col">Trial block</th><th scope="col">Trials</th><th scope="col">Mental demand</th><th scope="col">Frustration</th><th scope="col">Scene clarity</th><th scope="col">Mean time (min)</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.trialCount}</td><td>{mean(row.mentalDemand)}</td><td>{mean(row.frustration)}</td><td>{mean(row.overallSceneClarity)}</td><td>{minutes(row.responseTimeSeconds.mean)}</td></tr>)}</tbody>
      </table>
    </div>
    <p className="help-text">Seven-trial blocks, using only completed trials. Changes across blocks do not establish fatigue by themselves.</p>
  </section>;
}

function ExpressionCounts({ rows }: { rows: GroupSummary[] }) {
  return <details className="card analysis-disclosure">
    <summary>Explore spatial expression counts</summary>
    <p className="help-text">Descriptive means by actual expression count. Interpret small groups cautiously; count and word length may be related.</p>
    <div className="table-scroll">
      <table className="analysis-table">
        <thead><tr><th scope="col">Expressions</th><th scope="col">Trials</th><th scope="col">Mean words</th><th scope="col">Info sufficiency</th><th scope="col">Clarity</th><th scope="col">Spatial confidence</th><th scope="col">Mental demand</th><th scope="col">Frustration</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.trialCount}</td><td>{mean(row.presentedWordCount)}</td>{ratingMetrics.map(({ field }) => <td key={field}>{mean(row[field])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </details>;
}

function TrialResponses({ participant }: { participant: ParticipantAnalysis }) {
  const prefix = useId();
  const [expanded, setExpanded] = useState<number[]>([]);
  return <details className="analysis-disclosure trial-responses">
    <summary>Trial responses ({participant.trialMetrics.length})</summary>
    <p className="help-text">Expand a response to compare the original description with the participant’s free recall.</p>
    <div className="table-scroll" tabIndex={0} role="region" aria-label={`${participant.participantId} trial table`}>
      <table className="analysis-table trial-results-table">
        <thead><tr>
          <th scope="col">Trial</th><th scope="col">Artwork</th><th scope="col">Condition</th>
          <th scope="col">Words</th><th scope="col">Expressions</th><th scope="col">Info</th><th scope="col">Clarity</th><th scope="col">Spatial confidence</th><th scope="col">Mental demand</th><th scope="col">Frustration</th><th scope="col">Replays</th><th scope="col">Time (min)</th><th scope="col">Free recall</th>
        </tr></thead>
        <tbody>{participant.trialMetrics.map((row, index) => {
          const response = participant.freeRecallResponses[index];
          const isExpanded = expanded.includes(index);
          const panelId = `${prefix}-trial-${index}`;
          return <Fragment key={`${row.imageId}-${row.trialIndex ?? index}`}>
            <tr>
              <th scope="row">{row.trialIndex ?? index + 1}</th><td>{row.artworkNumber ?? row.imageId}</td><td>{conditionLabel(row.condition)}</td>
              <td>{format(row.presentedWordCount)}</td><td>{format(row.presentedSpatialExpressionCount)}</td><td>{format(row.informationSufficiency)}</td><td>{format(row.sceneClarity)}</td><td>{format(row.spatialConfidence)}</td><td>{format(row.mentalDemand)}</td><td>{format(row.frustration)}</td><td>{format(row.replayCount)}</td><td>{minutes(row.responseTimeSeconds)}</td>
              <td><button type="button" className="analysis-text-button" aria-expanded={isExpanded} aria-controls={panelId} aria-label={`${isExpanded ? "Hide" : "Read"} trial ${row.trialIndex ?? index + 1} recall`} onClick={() => setExpanded((prior) => prior.includes(index) ? prior.filter((i) => i !== index) : [...prior, index])}>{isExpanded ? "Hide" : "Read"}</button></td>
            </tr>
            <tr id={panelId} hidden={!isExpanded}><td colSpan={13}>
              {isExpanded && <div className="analysis-recall-pair">
                <div><strong>Presented description</strong><p>{response?.description || "Not recorded"}</p></div>
                <div><strong>Free recall</strong><p>{response?.response || "No response"}</p></div>
              </div>}
            </td></tr>
          </Fragment>;
        })}</tbody>
      </table>
    </div>
  </details>;
}

function ParticipantFindings({ participant, onlyParticipant }: { participant: ParticipantAnalysis; onlyParticipant: boolean }) {
  const hasInterview = !!participant.researcherInterviewNotes || participant.interviewResponses.some((response) => isInterviewAnswer(response.answer));
  return <details className="participant-analysis" open={onlyParticipant || undefined}>
    <summary>{participant.participantId} · {participant.overall.trialCount} completed trials</summary>
    {participant.excludedComprehensionTrials.length > 0 && <p className="help-text">Skipped: {participant.excludedComprehensionTrials.map((row) => `Trial ${row.trialIndex ?? "unknown"}`).join(", ")}.</p>}
    {participant.researcherPreliminaryAnalysis && <div className="qualitative-response"><h3>Preliminary findings</h3><p style={{ whiteSpace: "pre-wrap" }}>{participant.researcherPreliminaryAnalysis}</p></div>}
    <h3>Interview feedback</h3>
    {participant.researcherInterviewNotes && <div className="qualitative-response"><p style={{ whiteSpace: "pre-wrap" }}>{participant.researcherInterviewNotes}</p></div>}
    {participant.interviewResponses.filter((response) => isInterviewAnswer(response.answer)).map((response, index) => <div className="qualitative-response" key={`${response.question}-${index}`}><strong>{response.question}</strong><p>{response.answer}</p></div>)}
    {!hasInterview && <p className="help-text">No interview feedback recorded.</p>}
    <TrialResponses participant={participant} />
  </details>;
}

export function AnalysisDashboard() {
  const [records, setRecords] = useState<StudyRecord[]>([]);
  const [selection, setSelection] = useState("all");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(ANALYSIS_SESSION_KEY);
      if (!stored) throw new Error("No results loaded. Return to the study home and choose Fetch data and continue.");
      const parsed = JSON.parse(stored) as StudyRecord[];
      if (!Array.isArray(parsed)) throw new Error("The fetched data could not be read.");
      setRecords(parsed);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "The fetched data could not be read.");
    } finally {
      setLoaded(true);
    }
  }, []);

  const sessions = useMemo(() => currentStudySessions(records), [records]);
  const latestSessions = sessions.filter((session) => session.isLatest);
  const selectedRecords = useMemo(() => sessions.filter((session) => selection === "all" ? session.isLatest : String(session.index) === selection).map((session) => session.record), [sessions, selection]);
  // Spatial quiz and preference trials were not administered for this study.
  const analysis = useMemo(() => analyzeStudyRecords(selectedRecords), [selectedRecords]);
  const onlyParticipant = analysis.participants.length === 1;
  const duplicateSessions = sessions.length > latestSessions.length;

  return <main id="main-content" className="container analysis-page simple-analysis-page">
    <header className="site-header">
      <h1>Study results</h1>
      <p><a href="/">Return to study home</a></p>
    </header>
    {!loaded && <p role="status">Loading results…</p>}
    {error && <p className="error-message" role="alert">{error}</p>}
    {loaded && !error && sessions.length === 0 && <section className="card"><h2>No main-study results yet</h2><p>Only current, non-test participant sessions are shown.</p></section>}
    {loaded && sessions.length > 0 && <>
      <section className="card analysis-controls" aria-label="Study data">
        <div className="analysis-filter-row">
          {sessions.length > 1 ? <label className="analysis-select-label">Participant
            <select value={selection} onChange={(event) => setSelection(event.target.value)}>
              <option value="all">All participants ({latestSessions.length})</option>
              {sessions.map(({ record, index, participantId, isLatest }) => <option value={String(index)} key={record.id ?? index}>{participantId}{duplicateSessions && sessions.filter((session) => session.participantId === participantId).length > 1 ? ` · ${isLatest ? "Latest" : "Earlier"} · ${typeof record.serverSubmittedAt === "string" ? record.serverSubmittedAt : (record.id ?? `record ${index + 1}`).slice(-8)}` : ""}</option>)}
            </select>
          </label> : <strong>{sessions[0].participantId}</strong>}
          <div className="analysis-export-actions">
            <AccessibleButton type="button" variant="secondary" onClick={() => downloadJson("study-results-selected.json", selectedRecords)}>Export raw data</AccessibleButton>
            <AccessibleButton type="button" variant="secondary" onClick={() => downloadJson("study-analysis.json", exportCurrentSummary(analysis))}>Export summary</AccessibleButton>
          </div>
        </div>
        <p className="analysis-counts"><strong>{analysis.participantCount}</strong> {analysis.participantCount === 1 ? "participant" : "participants"} · <strong>{analysis.overall.trialCount}</strong> completed {analysis.overall.trialCount === 1 ? "trial" : "trials"} · {analysis.excludedComprehensionTrialCount} skipped</p>
        <p className="help-text">Comprehension only; spatial quiz scores and preference trials are excluded.{duplicateSessions ? " All participants uses the latest submission per participant; earlier sessions remain selectable." : ""}</p>
      </section>
      <ConditionComparison rows={analysis.byCondition} />
      <FatigueSummary rows={analysis.byTrialPosition} />
      <section className="card">
        <h2>Participant findings</h2>
        {analysis.participants.map((participant) => <ParticipantFindings key={participant.recordId || participant.participantId} participant={participant} onlyParticipant={onlyParticipant} />)}
      </section>
      <ExpressionCounts rows={analysis.bySpatialExpressionCount} />
    </>}
  </main>;
}
