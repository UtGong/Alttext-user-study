"use client";

import { useEffect, useMemo, useState } from "react";
import { AccessibleButton } from "@/components/AccessibleButton";
import {
  analyzeStudyRecords,
  ANALYSIS_SESSION_KEY,
  DEFAULT_ANALYSIS_SCOPE,
  AnalysisScope,
  GroupSummary,
  NumericSummary,
  StudyAnalysis,
  StudyRecord,
  TrialMetricSummary
} from "@/lib/analysis";

const format = (value: number | null, suffix = "") =>
  value === null ? "—" : `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${suffix}`;

const conditionLabel = (name: string) =>
  ({ baseline: "No Order", spatial2d: "Spatial 2D", spatial: "Spatial Depth" } as Record<string, string>)[name] ?? name;
const conditionOrder = (rows: GroupSummary[]) => [...rows].sort((a, b) => {
  const order = ["baseline", "spatial2d", "spatial"];
  return (order.includes(a.name) ? order.indexOf(a.name) : 3) - (order.includes(b.name) ? order.indexOf(b.name) : 3);
});
const minutes = (seconds: number | null) => seconds === null ? "—" : format(seconds / 60);
const mean = (summary: NumericSummary) => format(summary.mean);
const meanWithN = (summary: NumericSummary) =>
  summary.n > 0 ? `${mean(summary)} (n=${summary.n})` : "—";

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function SummaryCards({ analysis }: { analysis: StudyAnalysis }) {
  const cards = [
    ["Participants", analysis.participantCount],
    ["Comprehension trials", analysis.overall.trialCount],
    ["Excluded comprehension trials", analysis.excludedComprehensionTrialCount],
    ["Mean information sufficiency", mean(analysis.overall.contentComprehension)],
    ["Mean scene clarity", mean(analysis.overall.overallSceneClarity)],
    ["Mean spatial confidence", mean(analysis.overall.spatialRelationsConfidence)],
    ["Mean mental demand", mean(analysis.overall.mentalDemand)],
    ["Mean frustration", mean(analysis.overall.frustration)],
    ["Mean presented words", mean(analysis.overall.presentedWordCount)],
    ["Mean presented spatial expressions", mean(analysis.overall.presentedSpatialExpressionCount)],
    ["Total audio replays", analysis.overall.totalReplays],
    ["Recorded trial time (min)", minutes(analysis.overall.totalResponseTimeSeconds)],
    ...(analysis.scope.includeSpatialQuestions ? [["Spatial accuracy (definite answers)", format(analysis.overall.spatialAccuracyPercent, "%")], ["Uncertain answers", analysis.overall.uncertainAnswerCount]] : []),
    ...(analysis.scope.includePreferences ? [["Preference trials", analysis.preferenceTrialCount], ["No-preference choices", analysis.noPreferenceCount]] : [])
  ];

  return (
    <div className="analysis-card-grid">
      {cards.map(([label, value]) => (
        <div className="metric-card" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

type RelationshipSeries = {
  label: string;
  color: string;
  values: { x: number; y: number | null; n: number }[];
};

function RelationshipChart({
  title,
  description,
  series,
  yMinimum,
  yMaximum,
  yLabel,
  ySuffix = ""
}: {
  title: string;
  description: string;
  series: RelationshipSeries[];
  yMinimum: number;
  yMaximum: number;
  yLabel: string;
  ySuffix?: string;
}) {
  const chartId = `${title.replace(/\W+/g, "-").toLowerCase()}-heading`;
  const allPoints = series.flatMap((item) => item.values).filter((point) => point.y !== null);
  const xValues = allPoints.map((point) => point.x);
  const xMinimum = Math.min(...xValues);
  const xMaximum = Math.max(...xValues);
  const left = 58;
  const right = 18;
  const top = 18;
  const bottom = 48;
  const width = 560;
  const height = 300;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const xPosition = (value: number) =>
    left + ((value - xMinimum) / Math.max(1, xMaximum - xMinimum)) * plotWidth;
  const yPosition = (value: number) =>
    top + (1 - (value - yMinimum) / (yMaximum - yMinimum)) * plotHeight;
  const yTicks = Array.from({ length: 5 }, (_, index) =>
    yMinimum + ((yMaximum - yMinimum) * index) / 4
  );
  const xTicks = Array.from(new Set(xValues)).sort((a, b) => a - b);

  return (
    <section className="analysis-chart" aria-labelledby={chartId}>
      <h3 id={chartId}>{title}</h3>
      <p>{description}</p>
      {allPoints.length > 0 ? <>
        <svg
          className="relationship-chart"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${title}. ${series.flatMap((item) => item.values.filter((point) => point.y !== null).map((point) => `${item.label}, ${point.x} spatial expressions: ${format(point.y, ySuffix)}, n=${point.n}`)).join("; ")}`}
        >
          {yTicks.map((tick) => (
            <g key={tick}>
              <line className="chart-grid-line" x1={left} x2={width - right} y1={yPosition(tick)} y2={yPosition(tick)} />
              <text className="chart-tick" x={left - 8} y={yPosition(tick) + 4} textAnchor="end">{format(tick, ySuffix)}</text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text className="chart-tick" key={tick} x={xPosition(tick)} y={height - bottom + 22} textAnchor="middle">{tick}</text>
          ))}
          <line className="chart-axis" x1={left} x2={left} y1={top} y2={height - bottom} />
          <line className="chart-axis" x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} />
          <text className="chart-axis-label" x={left + plotWidth / 2} y={height - 8} textAnchor="middle">Number of spatial expressions</text>
          <text className="chart-axis-label" transform={`translate(15 ${top + plotHeight / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
          {series.map((item) => {
            const points = item.values.filter((point): point is { x: number; y: number; n: number } => point.y !== null);
            return <g key={item.label}>
              {points.length > 1 && <polyline className="chart-series-line" points={points.map((point) => `${xPosition(point.x)},${yPosition(point.y)}`).join(" ")} style={{ stroke: item.color }} />}
              {points.map((point) => <circle key={`${item.label}-${point.x}`} cx={xPosition(point.x)} cy={yPosition(point.y)} r={Math.min(9, 4 + Math.sqrt(point.n))} fill={item.color}><title>{item.label}: {format(point.y, ySuffix)} at {point.x} expressions (n={point.n})</title></circle>)}
            </g>;
          })}
        </svg>
        <div className="chart-legend" aria-label="Chart legend">
          {series.map((item) => <span key={item.label}><i style={{ background: item.color }} />{item.label}</span>)}
        </div>
      </> : <p className="help-text">No trials with recorded spatial-expression counts are available.</p>}
    </section>
  );
}

function AnalysisCharts({ analysis }: { analysis: StudyAnalysis }) {
  const expressionRows = analysis.bySpatialExpressionCount.filter((row) => row.name !== "Missing");
  const values = (getValue: (row: GroupSummary) => number | null) =>
    expressionRows.map((row) => ({ x: Number(row.name), y: getValue(row), n: row.trialCount }));

  return (
    <section className="card" aria-labelledby="analysis-charts-heading">
      <h2 id="analysis-charts-heading">Relationship analysis</h2>
      <p>These descriptive plots show how outcomes vary with the number of spatial expressions in the description presented. Connected points summarize count groups and do not imply causation.</p>
      <div className="analysis-chart-grid">
        {analysis.scope.includeSpatialQuestions && <RelationshipChart title="Spatial expressions and accuracy" description="Percent correct among eligible spatial answers at each expression count." series={[{ label: "Spatial accuracy", color: "#0b57d0", values: values((row) => row.spatialAccuracyPercent) }]} yMinimum={0} yMaximum={100} yLabel="Spatial accuracy" ySuffix="%" />} 
        <RelationshipChart title="Spatial expressions and experience ratings" description="Mean participant ratings on the 1–5 scale at each expression count." series={[
          { label: "Scene clarity", color: "#0b57d0", values: values((row) => row.overallSceneClarity.mean) },
          { label: "Spatial confidence", color: "#8a3ffc", values: values((row) => row.spatialRelationsConfidence.mean) },
          { label: "Information sufficiency", color: "#198038", values: values((row) => row.contentComprehension.mean) }
        ]} yMinimum={1} yMaximum={5} yLabel="Mean rating (1–5)" />
        <RelationshipChart title="Spatial expressions and workload" description="Mean workload ratings on the 1–5 scale at each expression count." series={[
          { label: "Mental demand", color: "#d9480f", values: values((row) => row.mentalDemand.mean) },
          { label: "Frustration", color: "#a2191f", values: values((row) => row.frustration.mean) }
        ]} yMinimum={1} yMaximum={5} yLabel="Mean rating (1–5)" />
      </div>
    </section>
  );
}

function ConditionExperienceChart({ rows }: { rows: GroupSummary[] }) {
  const metrics = [
    { label: "Information sufficiency", field: "contentComprehension" },
    { label: "Scene clarity", field: "overallSceneClarity" },
    { label: "Spatial confidence", field: "spatialRelationsConfidence" },
    { label: "Mental demand", field: "mentalDemand" },
    { label: "Frustration", field: "frustration" }
  ] as const;
  return <section className="card">
    <h2>Experience ratings by condition</h2>
    <p>Mean of completed trials, on the 1–5 scale. Lower mental demand and frustration are better.</p>
    <div className="analysis-chart-grid">
      {metrics.map(({ label, field }) => <section className="analysis-chart" key={field}>
        <h3>{label}</h3>
        {conditionOrder(rows).map(row => <div key={row.name} style={{ margin: "0.65rem 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
            <span>{conditionLabel(row.name)}</span><strong>{meanWithN(row[field])}</strong>
          </div>
          {row[field].mean !== null && <meter min={0} max={5} value={row[field].mean ?? 0} aria-label={`${conditionLabel(row.name)}, ${label}`} style={{ width: "100%", height: "1rem" }} />}
        </div>)}
      </section>)}
    </div>
  </section>;
}

function DescriptionMetricsTable({ title, rows }: { title: string; rows: GroupSummary[] }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <p>Cells report the mean and number of trials with a recorded value.</p>
      <div className="table-scroll">
        <table className="analysis-table">
          <thead>
            <tr>
              <th scope="col">Group</th>
              <th scope="col">Trials</th>
              <th scope="col">Complexity score</th>
              <th scope="col">Baseline spatial expressions</th>
              <th scope="col">Spatial-order expressions</th>
              <th scope="col">Spatial-order Kendall’s τ</th>
              <th scope="col">Presented words</th>
              <th scope="col">Presented expressions</th>
              <th scope="col">Presented Kendall’s τ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <th scope="row">{conditionLabel(row.name)}</th>
                <td>{row.trialCount}</td>
                <td>{meanWithN(row.complexityScore)}</td>
                <td>{meanWithN(row.baselineSpatialExpressionCount)}</td>
                <td>{meanWithN(row.spatialSpatialExpressionCount)}</td>
                <td>{meanWithN(row.spatialKendallTau)}</td>
                <td>{meanWithN(row.presentedWordCount)}</td>
                <td>{meanWithN(row.presentedSpatialExpressionCount)}</td>
                <td>{meanWithN(row.presentedKendallTau)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TrialMetricsTable({ rows, showSpatial }: { rows: TrialMetricSummary[]; showSpatial: boolean }) {
  return (
    <div className="table-scroll">
      <h3>Trial-level description metrics</h3>
      <table className="analysis-table">
        <thead>
          <tr>
            <th scope="col">Trial</th>
            <th scope="col">Image</th>
            <th scope="col">Condition</th>
            <th scope="col">Complexity</th>
            <th scope="col">Complexity score</th>
            <th scope="col">Baseline expressions</th>
            <th scope="col">Spatial-order expressions</th>
            <th scope="col">Spatial-order τ</th>
            <th scope="col">Words</th>
            <th scope="col">Presented expressions</th>
            <th scope="col">Presented τ</th>
            {showSpatial && <th scope="col">Spatial accuracy</th>}
            <th scope="col">Info sufficiency</th>
            <th scope="col">Scene clarity</th>
            <th scope="col">Spatial confidence</th>
            <th scope="col">Mental demand</th>
            <th scope="col">Frustration</th>
            <th scope="col">Replays</th>
            <th scope="col">Time (sec)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.imageId}-${row.trialIndex ?? index}`}>
              <td>{row.trialIndex ?? index + 1}</td>
              <th scope="row">{row.artworkNumber ?? (row.imageFilename || row.imageId || "Unknown")}</th>
              <td>{conditionLabel(row.condition)}</td>
              <td>{row.complexityLevel}</td>
              <td>{format(row.complexityScore)}</td>
              <td>{format(row.baselineSpatialExpressionCount)}</td>
              <td>{format(row.spatialSpatialExpressionCount)}</td>
              <td>{format(row.spatialKendallTau)}</td>
              <td>{format(row.presentedWordCount)}</td>
              <td>{format(row.presentedSpatialExpressionCount)}</td>
              <td>{format(row.presentedKendallTau)}</td>
              {showSpatial && <td>{format(row.spatialAccuracyPercent, "%")}</td>}
              <td>{format(row.informationSufficiency)}</td>
              <td>{format(row.sceneClarity)}</td>
              <td>{format(row.spatialConfidence)}</td>
              <td>{format(row.mentalDemand)}</td>
              <td>{format(row.frustration)}</td>
              <td>{format(row.replayCount)}</td>
              <td>{format(row.responseTimeSeconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OutcomeTable({ title, rows, showSpatial = false }: { title: string; rows: GroupSummary[]; showSpatial?: boolean }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="table-scroll">
        <table className="analysis-table">
          <thead>
            <tr>
              <th scope="col">Group</th>
              <th scope="col">Participants</th>
              <th scope="col">Trials</th>
              {showSpatial && <><th scope="col">Spatial accuracy</th><th scope="col">Uncertain</th></>}
              <th scope="col">Scene clarity</th>
              <th scope="col">Spatial confidence</th>
              <th scope="col">Information sufficiency</th>
              <th scope="col">Mental demand</th>
              <th scope="col">Frustration</th>
              <th scope="col">Total replays</th>
              <th scope="col">Mean trial time (min)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <th scope="row">{conditionLabel(row.name)}</th>
                <td>{row.participantCount}</td>
                <td>{row.trialCount}</td>
                {showSpatial && <><td>{format(row.spatialAccuracyPercent, "%")} ({row.spatialCorrect}/{row.spatialEligible})</td><td>{row.uncertainAnswerCount}</td></>}
                <td>{mean(row.overallSceneClarity)}</td>
                <td>{mean(row.spatialRelationsConfidence)}</td>
                <td>{mean(row.contentComprehension)}</td>
                <td>{mean(row.mentalDemand)}</td>
                <td>{mean(row.frustration)}</td>
                <td>{row.totalReplays}</td>
                <td>{minutes(row.responseTimeSeconds.mean)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SpatialBreakdownTable({ title, rows }: { title: string; rows: GroupSummary[] }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="table-scroll">
        <table className="analysis-table">
          <thead><tr><th scope="col">Group</th><th scope="col">Participants</th><th scope="col">Contributing trials</th><th scope="col">Correct</th><th scope="col">Eligible</th><th scope="col">Accuracy</th><th scope="col">Uncertain</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.name}><th scope="row">{conditionLabel(row.name)}</th><td>{row.participantCount}</td><td>{row.trialCount}</td><td>{row.spatialCorrect}</td><td>{row.spatialEligible}</td><td>{format(row.spatialAccuracyPercent, "%")}</td><td>{row.uncertainAnswerCount}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

export function AnalysisDashboard() {
  const [records, setRecords] = useState<StudyRecord[]>([]);
  const [selectedIndexes, setSelectedIndexes] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [scope, setScope] = useState<AnalysisScope>(DEFAULT_ANALYSIS_SCOPE);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(ANALYSIS_SESSION_KEY);
      if (!stored) {
        setError("No fetched data is available. Return home and use Fetch data and continue.");
        setLoaded(true);
        return;
      }
      const parsed = JSON.parse(stored) as StudyRecord[];
      if (!Array.isArray(parsed)) throw new Error("The fetched data could not be read.");
      setRecords(parsed);
      const mainStudyIndexes = parsed.flatMap((record, index) =>
        record.testMode !== true && record.schemaVersion === 15 && typeof record.participantId === "string" && /^P(?:0[1-9]|10)$/i.test(record.participantId)
          ? [index] : []);
      setSelectedIndexes(mainStudyIndexes);
      setLoaded(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "The fetched data could not be read.");
      setLoaded(true);
    }
  }, []);

  const selectedRecords = useMemo(
    () => records.filter((_, index) => selectedIndexes.includes(index)),
    [records, selectedIndexes]
  );
  const analysis = useMemo(() => analyzeStudyRecords(selectedRecords, scope), [selectedRecords, scope]);

  const toggleRecord = (index: number) => {
    setSelectedIndexes((current) =>
      current.includes(index) ? current.filter((value) => value !== index) : [...current, index]
    );
  };

  const recordLabel = (record: StudyRecord, index: number) => {
    const participant = record.participant as Record<string, unknown> | undefined;
    const participantId =
      (typeof record.participantId === "string" && record.participantId) ||
      (typeof participant?.participantId === "string" && participant.participantId) ||
      `Record ${index + 1}`;
    const session = typeof record.sessionId === "string" ? record.sessionId.slice(-8) : "";
    const submitted = typeof record.serverSubmittedAt === "string" ? record.serverSubmittedAt : "";
    return [participantId + (record.testMode === true ? " (test mode)" : ""),
      session ? "Session " + session : "", submitted].filter(Boolean).join(" · ");
  };

  return (
    <main id="main-content" className="container analysis-page">
      <header className="site-header">
        <p className="eyebrow">Researcher tools</p>
        <h1>Study analysis</h1>
        <p>Descriptive participant and aggregate analysis based on the current saved study schema.</p>
        <p><a href="/">Return to study home</a></p>
      </header>

      <section className="panel" aria-labelledby="select-data-heading">
        <h2 id="select-data-heading">Select data to analyze</h2>
        <p>
          Choose the participant records to include. Results update automatically when the
          selection changes. Numbered, non-test main-study records are selected by default; pilot records can be selected manually.
        </p>
        {records.length > 0 && (
          <fieldset className="fieldset">
            <legend>Fetched participant records</legend>
            <div className="button-row">
              <AccessibleButton
                type="button"
                variant="secondary"
                onClick={() => setSelectedIndexes(records.map((_, index) => index))}
              >
                Select all
              </AccessibleButton>
              <AccessibleButton
                type="button"
                variant="secondary"
                onClick={() => setSelectedIndexes([])}
              >
                Clear selection
              </AccessibleButton>
            </div>
            <div className="record-selection-list">
              {records.map((record, index) => (
                <label className="checkbox-label" key={`${record.id ?? "record"}-${index}`}>
                  <input
                    type="checkbox"
                    checked={selectedIndexes.includes(index)}
                    onChange={() => toggleRecord(index)}
                  />
                  <span>{recordLabel(record, index)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset className="fieldset">
          <legend>Analysis scope</legend>
          <p>Default: completed comprehension trials, experience ratings, description characteristics, and free recall/interviews. Explicitly skipped trials are always excluded.</p>
          <label className="checkbox-label"><input type="checkbox" checked={scope.includeSpatialQuestions} onChange={(event) => setScope((current) => ({ ...current, includeSpatialQuestions: event.target.checked }))} /><span>Include spatial-question scores (only when administered)</span></label>
          <label className="checkbox-label"><input type="checkbox" checked={scope.includePreferences} onChange={(event) => setScope((current) => ({ ...current, includePreferences: event.target.checked }))} /><span>Include preference trials (only when administered)</span></label>
        </fieldset>
        <div className="button-row">
          <AccessibleButton
            variant="secondary"
            disabled={selectedRecords.length === 0}
            onClick={() => downloadJson("study-results-selected.json", selectedRecords)}
          >
            Save original records and annotations as JSON
          </AccessibleButton>
          <AccessibleButton
            variant="secondary"
            disabled={selectedRecords.length === 0}
            onClick={() => downloadJson("study-analysis.json", analysis)}
          >
            Save analysis as JSON
          </AccessibleButton>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
      </section>

      {loaded && selectedRecords.length > 0 && (
        <div aria-live="polite">
          <section className="card">
            <h2>Overall experience and completion</h2>
            <p>
              {analysis.includedRecordCount} non-test records included; {analysis.excludedTestRecordCount} test-mode records excluded. {analysis.excludedComprehensionTrialCount} explicitly skipped comprehension trials excluded; {analysis.excludedPreferenceTrialCount} preference records excluded.
            </p>
            <SummaryCards analysis={analysis} />
          </section>

          <ConditionExperienceChart rows={analysis.byCondition} />
          <AnalysisCharts analysis={analysis} />

          <OutcomeTable title="Experience by condition" rows={conditionOrder(analysis.byCondition)} showSpatial={scope.includeSpatialQuestions} />
          <OutcomeTable title="Experience by image complexity" rows={analysis.byComplexity} showSpatial={scope.includeSpatialQuestions} />
          <OutcomeTable title="Experience by number of spatial expressions" rows={analysis.bySpatialExpressionCount} showSpatial={scope.includeSpatialQuestions} />
          <OutcomeTable title="Experience by trial position (7-trial blocks)" rows={analysis.byTrialPosition} showSpatial={scope.includeSpatialQuestions} />
          <DescriptionMetricsTable title="Description metrics by condition" rows={conditionOrder(analysis.byCondition)} />
          <DescriptionMetricsTable title="Description metrics by image complexity" rows={analysis.byComplexity} />
          {scope.includeSpatialQuestions && <><SpatialBreakdownTable title="Spatial accuracy by frame of reference" rows={analysis.byFrameOfReference} /><SpatialBreakdownTable title="Spatial accuracy by object focus" rows={analysis.byObjectFocus} /></>}

          {scope.includePreferences && <section className="card">
            <h2>Preference results</h2>
            <div className="table-scroll">
              <table className="analysis-table">
                <thead><tr><th scope="col">Condition</th><th scope="col">Appearances</th><th scope="col">First choices</th><th scope="col">First-choice rate</th><th scope="col">Mean rank</th><th scope="col">Mean spatial expressions</th><th scope="col">Mean Kendall’s τ</th><th scope="col">Rank counts</th></tr></thead>
                <tbody>
                  {analysis.preference.map((item) => (
                    <tr key={item.condition}>
                      <th scope="row">{item.condition}</th><td>{item.appearances}</td><td>{item.firstChoices}</td><td>{format(item.firstChoicePercent, "%")}</td><td>{format(item.meanRank)}</td><td>{meanWithN(item.spatialExpressionCount)}</td><td>{meanWithN(item.kendallTau)}</td><td>{Object.entries(item.rankCount).map(([rank, count]) => `${rank}: ${count}`).join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>}

          <section className="card">
            <h2>Individual participant experience</h2>
            {analysis.participants.map((participant) => (
              <details className="participant-analysis" key={participant.recordId || participant.participantId} open={analysis.participants.length === 1 || undefined}>
                <summary>{participant.participantId} — {participant.overall.trialCount} completed trials; scene clarity {mean(participant.overall.overallSceneClarity)}/5{scope.includeSpatialQuestions ? ` · ${format(participant.overall.spatialAccuracyPercent, "%")} spatial accuracy` : ""}</summary>
                <p>Schema {participant.schemaVersion ?? "unknown"}; app {participant.appVersion || "unknown"}; sequence group {participant.sequenceGroup || "unknown"}.</p>
                <p>{participant.overall.trialCount} included comprehension trials; {participant.excludedComprehensionTrials.length} explicitly skipped; {participant.excludedPreferenceTrialCount} excluded preference records. Recorded trial time: {minutes(participant.overall.totalResponseTimeSeconds)} minutes.</p>
                {participant.excludedComprehensionTrials.length > 0 && <ul>{participant.excludedComprehensionTrials.map((trial, index) => <li key={index}>Trial {trial.trialIndex ?? "unknown"} (artwork {trial.artworkNumber ?? "unknown"}): {trial.reason}</li>)}</ul>}
                {participant.researcherPreliminaryAnalysis && <section className="qualitative-response"><h3>Preliminary analysis</h3><p style={{ whiteSpace: "pre-wrap" }}>{participant.researcherPreliminaryAnalysis}</p></section>}
                <OutcomeTable title="Condition results" rows={conditionOrder(participant.byCondition)} showSpatial={scope.includeSpatialQuestions} />
                <DescriptionMetricsTable title="Description characteristics by condition" rows={conditionOrder(participant.byCondition)} />
                <OutcomeTable title="Experience over time (7-trial blocks)" rows={participant.byTrialPosition} showSpatial={scope.includeSpatialQuestions} />
                <TrialMetricsTable rows={participant.trialMetrics} showSpatial={scope.includeSpatialQuestions} />
                {participant.preference.length > 0 && (
                  <div className="table-scroll">
                    <h3>Preference results</h3>
                    <table className="analysis-table">
                      <thead><tr><th scope="col">Condition</th><th scope="col">First choices</th><th scope="col">First-choice rate</th><th scope="col">Mean rank</th><th scope="col">Mean spatial expressions</th><th scope="col">Mean Kendall’s τ</th></tr></thead>
                      <tbody>{participant.preference.map((item) => (
                        <tr key={item.condition}><th scope="row">{item.condition}</th><td>{item.firstChoices}</td><td>{format(item.firstChoicePercent, "%")}</td><td>{format(item.meanRank)}</td><td>{meanWithN(item.spatialExpressionCount)}</td><td>{meanWithN(item.kendallTau)}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                {participant.dataQualityFlags.length > 0 && (
                  <div><h3>Data-quality flags</h3><ul>{participant.dataQualityFlags.map((flag) => <li key={flag}>{flag}</li>)}</ul></div>
                )}
                {scope.includePreferences && <><h3>Preference explanations</h3>
                {participant.preferenceExplanations.map((response, index) => (
                  <div className="qualitative-response" key={`${response.preferredCondition}-${index}`}><strong>Preferred condition: {response.preferredCondition || "Unknown"}</strong><p>{response.explanation || "No response"}</p></div>
                ))}</>}
                <h3>Free recall responses (for manual coding)</h3>
                {participant.freeRecallResponses.map((response, index) => (
                  <div className="qualitative-response" key={`${response.imageId}-${index}`}>
                    <strong>Trial {response.trialIndex ?? index + 1} · Artwork {response.artworkNumber ?? response.imageId} · {conditionLabel(response.condition)}</strong>
                    <p>{response.response || "No response"}</p>
                    {response.description && <details><summary>Presented description</summary><p>{response.description}</p></details>}
                  </div>
                ))}
                <h3>Interview responses</h3>
                {participant.researcherInterviewNotes && <div className="qualitative-response"><strong>Researcher interview notes</strong><p style={{ whiteSpace: "pre-wrap" }}>{participant.researcherInterviewNotes}</p></div>}
                {participant.interviewResponses.map((response, index) => (
                  <div className="qualitative-response" key={`${response.question}-${index}`}><strong>{response.question}</strong><p>{response.answer || "No response"}</p></div>
                ))}
              </details>
            ))}
          </section>

          <section className="card">
            <h2>Updated analysis plan</h2>
            <ol>
              <li><strong>Comprehension:</strong> manually code free recall for correctly recalled objects and relationships. Include spatial-question accuracy only for administered assessments.</li>
              <li><strong>Description metrics:</strong> report spatial-expression counts and Kendall&apos;s τ for the baseline, spatial-order, and actually presented descriptions, alongside image complexity.</li>
              <li><strong>Secondary outcomes:</strong> scene clarity, spatial confidence, content comprehension, mental demand, frustration, replay behavior, and response time.</li>
              <li><strong>Preference:</strong> analyze only when administered; exclude explicitly skipped trials.</li>
              <li><strong>Potential confounds:</strong> description length, spatial expression count, artwork complexity, trial position, and replays.</li>
              <li><strong>Qualitative analysis:</strong> manually code free recall, preference explanations, and interviews; report a codebook and inter-rater agreement rather than automated scores.</li>
              <li><strong>Final inference:</strong> after data collection, inspect distributions and use participant/image-aware mixed models or corrected paired nonparametric tests. Report effect sizes and uncertainty, not p-values alone.</li>
            </ol>
            <ul>{analysis.analysisNotes.map((note) => <li key={note}>{note}</li>)}</ul>
          </section>
        </div>
      )}
    </main>
  );
}
