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

const { participantCode } = loadStudyModule("@/lib/config");
const { createPreferencePlan, createRandomizedComprehensionOrder, getPreferenceStimulus } = loadStudyModule("@/lib/stimuli");

test("numbers, padded numbers and codes reproduce the same schedule", () => {
  for (let i = 1; i <= 10; i++) {
    const code = "P" + String(i).padStart(2, "0");
    for (const raw of [String(i), code.slice(1), code, " p" + i + " "]) {
      assert.equal(participantCode(raw), code);
      assert.equal(assignedGroup(raw), "AAAABBBCCC"[i-1]);
      assert.deepEqual(createRandomizedComprehensionOrder(raw), createRandomizedComprehensionOrder(code));
      assert.deepEqual(createPreferencePlan(raw), createPreferencePlan(code));
    }
  }
  for (const invalid of ["", "0", "00", "P00", "11", "-1", "1.5", "A", "P01x"]) {
    assert.equal(participantCode(invalid), undefined);
    assert.equal(assignedGroup(invalid), undefined);
  }
});

test("trial order and preference positions are balanced over all ten schedules", () => {
  const records = Array.from({length:10}, (_,i) =>
    createMockStudyData({participant:{participantId:String(i+1),sequenceGroup:"A"},selectedConditions:STUDY_CONDITIONS,studyMode:"full-study"}));
  const balanced = values => {
    assert.equal(new Set(values).size, 3);
    const counts = [...new Set(values)].map(x => values.filter(y => y === x).length);
    assert.deepEqual(counts.sort(), [3,3,4]);
  };
  for (let i=0; i<21; i++) {
    const trials = records.map(r => r.comprehensionResponses[i]);
    assert.equal(new Set(trials.map(t => t.uuid)).size, 10);
    balanced(trials.map(t => t.condition));
  }
  for (let i=0; i<3; i++) {
    balanced(records.map(r => getPreferenceStimulus(r.preferencePlan[i].trialId).rowIndex));
    for (let position=0; position<3; position++) {
      balanced(records.map(r => r.preferencePlan[i].conditions[position]));
    }
  }
  for (const artwork of [16,17,25]) {
    const orders = records.map(r => r.preferenceResponses.find(t=>t.rowIndex===artwork).randomizedOrder);
    assert.equal(new Set(orders.map(order => order.map(o => o.condition).join(","))).size, 6);
    for (let j=0; j<3; j++) balanced(orders.map(order => order[j].condition));
  }
});


const { resolveParticipantSetup } = loadStudyModule("@/lib/config");

test("the reserved test ID enables testing from ordinary study setup", () => {
  for (const id of ["test", "TEST", " TeSt "]) {
    assert.deepEqual(resolveParticipantSetup(id, false, "B"), {
      participantId: "test", sequenceGroup: "B", testMode: true
    });
  }
  for (let i = 1; i <= 10; i++) {
    assert.deepEqual(resolveParticipantSetup(String(i), false, "A"), {
      participantId: "P" + String(i).padStart(2, "0"),
      sequenceGroup: "AAAABBBCCC"[i-1],
      testMode: false
    });
  }
  for (const id of ["", "testing", "P11", "TEST_1"]) {
    assert.equal(resolveParticipantSetup(id, false, "A"), undefined);
  }
  assert.deepEqual(resolveParticipantSetup("custom-qa", true, "C"), {
    participantId: "custom-qa", sequenceGroup: "C", testMode: true
  });
});
