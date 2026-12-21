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

const { assignedGroup, STUDY_CONDITIONS } = loadStudyModule("@/lib/config");
const { createMockStudyData } = loadStudyModule("@/lib/mockStudyData");
const expected = {
  A: ["baseline", "spatial2d", "spatial"],
  B: ["spatial2d", "spatial", "baseline"],
  C: ["spatial", "baseline", "spatial2d"]
};

test("all ten participants receive balanced comprehension and preference trials", () => {
  const exposures = {baseline: 0, spatial2d: 0, spatial: 0};
  for (let i=1; i<=10; i++) {
    const participantId = "P" + String(i).padStart(2, "0");
    const sequenceGroup = assignedGroup(participantId);
    assert.equal(sequenceGroup, "AAAABBBCCC"[i-1]);
    const record = createMockStudyData({participant:{participantId, sequenceGroup}, selectedConditions:STUDY_CONDITIONS,studyMode:"full-study"});
    assert.equal(new Set(record.comprehensionOrder).size, 21);
    const answers = record.comprehensionResponses;
    assert.deepEqual(answers.map(t=>t.trialId),record.comprehensionOrder);
    for (const trial of answers) {
      assert.equal(trial.condition, expected[sequenceGroup][Number(trial.imageSet.at(-1))-1]);
      assert.equal(trial.spatialAccuracyScore, 4);
      exposures[trial.condition]++;
    }
    const prefs = record.preferenceResponses;
    assert.deepEqual(prefs.map(t=>t.rowIndex).sort(),[16,17,25]);
    for (const condition of STUDY_CONDITIONS) {
      assert.equal(answers.filter(t=>t.condition===condition).length,7);
      assert.deepEqual(prefs.map(t=>t.randomizedOrder.find(o=>o.condition===condition).displayPosition).sort(),[1,2,3]);
    }
  }
  assert.deepEqual(exposures,{baseline:70,spatial2d:70,spatial:70});
  assert.equal(assignedGroup("TEST_QA"), undefined);
});
