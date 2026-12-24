import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const modules = new Map();
function loadStudyModule(id) {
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
const { analyzeStudyRecords, currentStudySessions } = loadStudyModule("@/lib/analysis");

function trial(index, condition, freeRecall="Some remembered objects.") {
  return {
    trialIndex:index, rowIndex:index, condition, freeRecall,
    presentedWordCount:index*10, spatialExpressionCount:index,
    replayCount:index-1, responseTimeMs:60000*index,
    ratings: { overallSceneClarity:{value:4}, contentComprehension:{value:3}, spatialRelationsConfidence:{value:2} },
    workload: { frustration:{value:1}, mentalDemand:{value:2} },
    spatialAccuracyScore:3, spatialEligibleQuestionCount:4, spatialAccuracyProportion:0.75,
    spatialAnswers:[{answer:"Yes",correctAnswer:"Yes",isCorrect:true}]
  };
}
function record() {
  return {
    participantId:"P99", testMode:false,
    comprehensionResponses:[
      trial(1,"baseline"),trial(2,"spatial2d"),trial(8,"spatial"),
      trial(21,"baseline","(skip this trial)")
    ],
    preferenceResponses:[
      {preferenceChoice:"A", preferredCondition:"baseline", bestChoice:"A", explanation:"(skip trial)"},
      {preferenceChoice:"none", preferredCondition:"none", explanation:"No preference."}
    ],
    researcherAnalysis:{interviewNotes:"Sample researcher note"}
  };
}
test("default scope counts only administered completed comprehension trials; preserves raw record", () => {
  const raw=record();
  const before=JSON.stringify(raw);
  const analysis=analyzeStudyRecords([raw,{...record(),testMode:true}]);
  assert.equal(analysis.overall.trialCount,3);
  assert.equal(analysis.excludedComprehensionTrialCount,1);
  assert.equal(analysis.excludedPreferenceTrialCount,2);
  assert.equal(analysis.preferenceTrialCount,0);
  assert.equal(analysis.overall.spatialAccuracyPercent,null);
  assert.equal(analysis.overall.spatialEligible,0);
  assert.equal(analysis.overall.overallSceneClarity.mean,4);
  assert.equal(analysis.overall.presentedWordCount.mean,36.67);
  assert.equal(analysis.overall.totalResponseTimeSeconds,660);
  assert.equal(analysis.overall.totalReplays,8);
  assert.equal(analysis.excludedTestRecordCount,1);
  assert.deepEqual(analysis.participants[0].trialMetrics.map(x=>x.trialIndex), [1,2,8]);
  assert.deepEqual(analysis.participants[0].excludedComprehensionTrials.map(x=>x.trialIndex), [21]);
  assert.equal(analysis.participants[0].freeRecallResponses.length,3);
  assert.equal(analysis.participants[0].researcherInterviewNotes,"Sample researcher note");
  assert.equal(analysis.byTrialPosition.length,2);
  assert.equal(JSON.stringify(raw),before);
});
test("optional administered assessments still exclude skips; record-level exclusions override scope", () => {
  const raw=record();
  const scope={includeSpatialQuestions:true,includePreferences:true};
  const result=analyzeStudyRecords([raw],scope);
  assert.equal(result.overall.spatialAccuracyPercent,75);
  assert.equal(result.preferenceTrialCount,1);
  assert.equal(result.noPreferenceCount,1);
  raw.researcherAnalysis={excludeSpatialQuestions:true,excludePreferences:true};
  const excluded=analyzeStudyRecords([raw],scope);
  assert.equal(excluded.overall.spatialAccuracyPercent,null);
  assert.equal(excluded.preferenceTrialCount,0);
  assert.equal(excluded.overall.trialCount,3);
  assert.match(excluded.participants[0].dataQualityFlags.join(" "),/not administered/);
});

test("current study selector excludes pilots and tests; keeps the latest session per participant", () => {
  const records = [
    { id:"new-p1", participantId:"P01", schemaVersion:15 },
    { id:"test", participantId:"P02", schemaVersion:15, testMode:true },
    { id:"prior-study", participantId:"P02", schemaVersion:14 },
    { id:"new-p2", participantId:"2", schemaVersion:15 },
    { id:"old-p1", participantId:"P01", schemaVersion:15 },
    { id:"pilot", participantId:"pilot", schemaVersion:15 }
  ];
  const sessions = currentStudySessions(records);
  assert.deepEqual(sessions.map((session) => session.record.id), ["new-p1", "old-p1", "new-p2"]);
  assert.deepEqual(sessions.filter((session) => session.isLatest).map((session) => session.record.id), ["new-p1", "new-p2"]);
});
