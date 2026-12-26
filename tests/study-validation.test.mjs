import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const stimuli = JSON.parse(await readFile(new URL("../data/stimuli.json", import.meta.url), "utf8"));
const stimulusReview = JSON.parse(await readFile(new URL("../data/stimulusReview.json", import.meta.url), "utf8"));
const comprehension = stimuli.filter((item) => item.role === "comprehension");
const preference = stimuli.filter((item) => item.role === "preference");
const activeConditions = ["baseline", "spatial2d", "spatial"];
const assignments = [[2,4,9,10,11,14,21], [1,3,7,12,15,18,24], [5,6,8,13,19,20,22]];

test("December study assignments match the final numbered artworks", async () => {
  assert.equal(stimuli.length, 24);
  assert.equal(new Set(stimuli.map(item => item.uuid)).size, 24);
  assert.deepEqual(preference.map(item => item.rowIndex), [16,17,25]);
  const reserve = JSON.parse(await readFile(new URL("../data/reserve.json", import.meta.url), "utf8"));
  assert.equal(reserve.rowIndex, 23);
  assert.ok(!stimuli.some(a => a.uuid === reserve.uuid));
  for (const [i, numbers] of assignments.entries()) {
    const rows = comprehension.filter(a => a.imageSet === "set" + (i+1));
    assert.deepEqual(rows.map(a => a.rowIndex), numbers);
    assert.equal(rows.flatMap(a => a.spatialQuestions).filter(q => q.correctAnswer === "Yes").length, 14);
  }
  assert.ok(stimulusReview.rejected.every(item => !stimuli.some(a => a.uuid === item.uuid)));
  const all = [...stimuli, reserve].sort((a,b)=>a.rowIndex-b.rowIndex);
  assert.equal(new Set(all.flatMap(a=>a.spatialQuestions.map(q=>q.id))).size,100);
  const keys = "NNYY NYNY YNNN YYYN YNNY NYYN NYNY NYNN NNYN YNYN NYNY NYNY YYNN YNNY YYYN NYNY NYNY NYNY NYNY YNYN NNYY YNYY NYNY YNYN YYNN".split(" ");
  for (const [i, item] of all.entries()) {
    assert.equal(item.rowIndex, i+1);
    assert.equal(item.spatialQuestions.map(q => q.correctAnswer[0]).join(""), keys[i]);
    assert.ok(item.spatialQuestions.every(q => q.question.endsWith("?") && q.options.includes(q.correctAnswer)));
    assert.deepEqual(Object.keys(item.descriptions).sort(), [...activeConditions].sort());
    for (const c of activeConditions) {
      assert.ok(item.descriptions[c].trim().length > 0);
      assert.ok(item.descriptionMetrics[c].spatialExpressionCount > 0);
      assert.ok(item.descriptionMetrics[c].wordCount > 0);
    }
  }
});

test("catalog uses study numbers and all three conditions", async () => {
  const catalog = await readFile(new URL("../app/stimuli/page.tsx", import.meta.url), "utf8");
  assert.match(catalog, /stimulus.rowIndex/);
  assert.match(catalog, /STUDY_CONDITIONS\.map/);
  assert.ok(stimuli.every(a => a.complexityLevel === "unknown" || Number.isFinite(a.complexityScore)));
});

test("comprehension playback and questions share one page with image controls last", async () => {
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  assert.match(flow, /<AudioDescriptionPlayer[\s\S]*Scene recall[\s\S]*Spatial relations[\s\S]*Experience[\s\S]*Workload[\s\S]*<StimulusImageToggle[\s\S]*Save and continue/);
  assert.doesNotMatch(flow, /type Step|setStep|Continue to questions/);
});

test("comprehension and preference images are disjoint", async () => {
  const source = await readFile(new URL("../lib/stimuli.ts", import.meta.url), "utf8");
  assert.equal(new Set(stimuli.map((item) => item.imageFilename)).size, stimuli.length);
  assert.match(source, /`\$\{stimulus\.role\}:\$\{stimulus\.imageSet\}:\$\{stimulus\.uuid\}`/);
  assert.match(source, /map\(createStimulusTrialId\)/);
  assert.doesNotMatch(source, /find\(\(stimulus\) => stimulus\.uuid ===/);
});

test("description metrics are available for every presented condition", async () => {
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  assert.ok(stimuli.every((item) => activeConditions.every((condition) => item.descriptionMetrics?.[condition])));
  assert.match(flow, /stimulus\.descriptionMetrics\?\.baseline\?\.spatialExpressionCount \?\? null/);
  assert.match(flow, /const spatialExpressionCount = stimulus\.descriptionMetrics\?\.\[condition\]\?\.spatialExpressionCount \?\? null/);
});

test("preference stimuli do not require comprehension questions", () => {
  assert.ok(preference.every((item) => Array.isArray(item.spatialQuestions)));
});

test("participant-facing Likert labels include numeric scale points", async () => {
  const source = await readFile(new URL("../components/LikertScale.tsx", import.meta.url), "utf8");
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  assert.match(source, /\{score\}: \{labels\[score - 1\]\}/);
  assert.match(flow, /\["Not at all", "Slightly", "Moderately", "Very", "Extremely well"\]/);
  assert.match(source, /"Not at all"/);
  assert.match(flow, /The description gave me enough information about where things were in the image\./);
  assert.doesNotMatch(flow, /After listening to this description, I feel confident that I understand the artwork\./);
  assert.doesNotMatch(flow, /This description gave me enough information to understand the image\./);
});

test("participant questions provide speech playback controls", async () => {
  const button = await readFile(new URL("../components/QuestionAudioButton.tsx", import.meta.url), "utf8");
  const radio = await readFile(new URL("../components/RadioGroup.tsx", import.meta.url), "utf8");
  const likert = await readFile(new URL("../components/LikertScale.tsx", import.meta.url), "utf8");
  const comprehensionFlow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const preferenceFlow = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");

  assert.match(button, /speakText/);
  assert.match(button, /Play question/);
  assert.match(radio, /Answer choices:/);
  assert.match(radio, /QuestionAudioButton/);
  assert.match(likert, /text=\{legend\}/);
  assert.doesNotMatch(likert, /Answer choices:/);
  const grouped = await readFile(new URL("../components/FeedbackRatingGroup.tsx", import.meta.url), "utf8");
  assert.match(grouped, /QuestionAudioButton text=\{scaleText\}/);
  assert.match(likert, /QuestionAudioButton/);
  assert.match(comprehensionFlow, /recallPrompt[\s\S]*QuestionAudioButton/);
  assert.match(preferenceFlow, /What made the spatial arrangement clearer[\s\S]*QuestionAudioButton/);
});

test("every active trial provides an accessible image show and hide control", async () => {
  const toggle = await readFile(new URL("../components/StimulusImageToggle.tsx", import.meta.url), "utf8");
  const comprehensionFlow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const preferenceFlow = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");

  assert.match(toggle, /"Show image"/);
  assert.match(toggle, /"Hide image"/);
  assert.match(toggle, /aria-expanded=\{visible\}/);
  assert.match(toggle, /`\/images\/\$\{encodeURIComponent\(imageFilename\)\}`/);
  assert.match(toggle, /imageUrl\?\.trim\(\)/);
  assert.match(toggle, /The image file is unavailable/);
  assert.match(comprehensionFlow, /<StimulusImageToggle[\s\S]*imageFilename=\{stimulus\.imageFilename\}/);
  assert.match(preferenceFlow, /<StimulusImageToggle[\s\S]*imageFilename=\{stimulus\.imageFilename\}/);
});

test("consent and every answer type support speech interaction", async () => {
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const choice = await readFile(new URL("../components/SpeechChoiceInput.tsx", import.meta.url), "utf8");
  const radio = await readFile(new URL("../components/RadioGroup.tsx", import.meta.url), "utf8");
  const likert = await readFile(new URL("../components/LikertScale.tsx", import.meta.url), "utf8");
  const preference = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");

  assert.match(app, /Play complete consent form/);
  assert.match(app, /name="consentDecision"/);
  assert.match(app, /Confirm consent decision/);
  assert.match(app, /id="participant-id"[\s\S]*onChange=\{\(participantId\)/);
  assert.match(choice, /window\.SpeechRecognition \|\| window\.webkitSpeechRecognition/);
  assert.match(choice, /Speak a choice or its number/);
  assert.match(choice, /Selected \$\{match\.label\}/);
  assert.match(choice, /review it before continuing/i);
  assert.match(radio, /<SpeechChoiceInput[\s\S]*options=\{options\}/);
  assert.match(likert, /<SpeechChoiceInput[\s\S]*onChange=\{\(nextValue\) => onChange\(Number\(nextValue\)\)\}/);
  assert.match(preference, /name="preferred-description"/);
  assert.match(preference, /<RadioGroup/);
});

test("revised participant-facing study questions are present", async () => {
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const comprehensionFlow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const preferenceFlow = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");
  const player = await readFile(new URL("../components/AudioDescriptionPlayer.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(app, /BLV Image Description Study|Accessible User Study Interface/);
  assert.doesNotMatch(comprehensionFlow, /In 1-2 sentences, what was the main focus of the scene\?/);
  assert.match(comprehensionFlow, /Mention what you remember, including the people or objects present/);
  assert.match(comprehensionFlow, /\["Not sure"\]/);
  assert.doesNotMatch(preferenceFlow, /Question 1: Best description|Which description helped you understand the image best/);
  assert.match(preferenceFlow, /Which description communicates the spatial arrangement more clearly\?/);
  assert.match(preferenceFlow, /label: "No preference"/);
  assert.match(preferenceFlow, /preferenceChoice === "none" \? "No preference"/);
  assert.doesNotMatch(player, /You may play and replay this description as many times as needed/);
  assert.match(app, /<h2>Final Questions<\/h2>/);
  assert.match(app, /clear mental map of a scene right away/);
  assert.match(app, /mentally tiring or overwhelming/);
  assert.match(app, /most important rule you would recommend/);
});

test("uncertain spatial answers are recorded but excluded from accuracy scoring", async () => {
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const scoring = await readFile(new URL("../lib/scoring.ts", import.meta.url), "utf8");
  const types = await readFile(new URL("../types/study.ts", import.meta.url), "utf8");

  assert.match(flow, /const isUncertain = answer === "Not sure"/);
  assert.match(flow, /isCorrect: q\.correctAnswer && !isUncertain \? answer === q\.correctAnswer : null/);
  assert.match(scoring, /answer\.correctAnswer !== null && !answer\.isUncertain/);
  assert.match(scoring, /frameOfReference === "intrinsic"/);
  assert.match(scoring, /frameOfReference === "absolute"/);
  assert.match(flow, /spatialAccuracyProportion: accuracy\.overall\.proportion/);
  assert.match(types, /isUncertain: boolean/);
});

test("all participant answers are retained in the Firestore payload and exports", async () => {
  const route = await readFile(new URL("../app/api/save-result/route.ts", import.meta.url), "utf8");
  const save = await readFile(new URL("../lib/saveResult.ts", import.meta.url), "utf8");
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const preferenceFlow = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const exportSource = await readFile(new URL("../lib/export.ts", import.meta.url), "utf8");

  assert.match(save, /body: JSON\.stringify\(state\)/);
  assert.match(route, /const resultToSave = \{[\s\S]*\.\.\.body/);
  assert.match(route, /transaction\.create\(reference, resultToSave\)/);
  assert.match(flow, /freeRecall,[\s\S]*spatialAnswers: answers/);
  assert.match(flow, /participantId:[\s\S]*sessionId:[\s\S]*trialId/);
  assert.match(flow, /role:[\s\S]*pilotIndex:[\s\S]*condition/);
  assert.match(flow, /baselineSpatialExpressionCount[\s\S]*spatialKendallTau/);
  assert.match(flow, /eventSequence: current\.length \+ 1/);
  assert.match(flow, /ratings: \{ overallSceneClarity:[\s\S]*spatialRelationsConfidence:[\s\S]*contentComprehension:/);
  assert.match(flow, /workload: \{ mentalDemand:[\s\S]*frustration:/);
  assert.doesNotMatch(flow, /effort:/);
  assert.match(preferenceFlow, /ranking,[\s\S]*explanation/);
  assert.match(preferenceFlow, /preferenceChoice,[\s\S]*preferredCondition/);
  assert.match(app, /interviewResponses: questions\.map[\s\S]*questionId:[\s\S]*question:[\s\S]*answer:/);
  assert.match(app, /practiceResponse: practiceResponse\.trim\(\)/);
  assert.match(flow, /freeRecallQuestion: recallPrompt/);
  assert.match(flow, /ratingQuestions[\s\S]*workloadQuestions/);
  assert.match(preferenceFlow, /rankingQuestion,[\s\S]*explanationQuestion/);
  assert.match(exportSource, /spatialAnswersJson: response\.spatialAnswers/);
  assert.match(exportSource, /explanation: response\.explanation/);
  assert.match(exportSource, /answer: response\.answer/);
});

test("open-ended answers support editable live transcription", async () => {
  const input = await readFile(new URL("../components/SpeechAnswerInput.tsx", import.meta.url), "utf8");
  const comprehensionFlow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const preferenceFlow = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");

  assert.match(input, /window\.SpeechRecognition \|\| window\.webkitSpeechRecognition/);
  assert.match(input, /stopSpeech\(\)/);
  assert.match(input, /SPEECH_INPUT_STARTING_EVENT/);
  assert.match(input, /Start speaking/);
  assert.match(input, /Stop transcription/);
  assert.match(input, /Review and edit the transcript before continuing/);
  assert.match(input, /not microphone audio/);
  assert.match(input, /Live transcription is not supported in this browser/);
  assert.doesNotMatch(comprehensionFlow, /id="gist-answer"/);
  assert.match(comprehensionFlow, /<SpeechAnswerInput id="free-recall"/);
  assert.match(preferenceFlow, /<SpeechAnswerInput[\s\S]*id="ranking-explanation"/);
  assert.match(app, /id="practice-response"[\s\S]*onChange=\{setPracticeResponse\}/);
  assert.match(app, /interviewResponses: questions\.map/);
});

test("speech-input consent and schema include final interview transcripts", async () => {
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const config = await readFile(new URL("../lib/config.ts", import.meta.url), "utf8");
  const types = await readFile(new URL("../types/study.ts", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/save-result/route.ts", import.meta.url), "utf8");
  const exportSource = await readFile(new URL("../lib/export.ts", import.meta.url), "utf8");

  assert.match(app, /optional live speech recognition/);
  assert.match(app, /speech[\s\S]*service may process the audio/);
  assert.match(config, /STUDY_SCHEMA_VERSION = 15/);
  assert.match(types, /schemaVersion: 15/);
  assert.match(types, /interviewResponses: InterviewResponse\[\]/);
  assert.match(route, /interviewAnswerCount/);
  assert.match(exportSource, /exportInterviewCsv/);
  assert.match(exportSource, /exportInterviewCsv\(state\)/);
});

test("three fixed conditions are counterbalanced across sequence groups", async () => {
  const config = await readFile(new URL("../lib/config.ts", import.meta.url), "utf8");
  const source = await readFile(new URL("../lib/stimuli.ts", import.meta.url), "utf8");

  assert.match(config, /A: \{ set1: 0, set2: 1, set3: 2 \}/);
  assert.match(config, /B: \{ set1: 1, set2: 2, set3: 0 \}/);
  assert.match(config, /C: \{ set1: 2, set2: 0, set3: 1 \}/);
  assert.match(config, /STUDY_CONDITIONS(?:: Condition\[\])? = \["baseline", "spatial2d", "spatial"\]/);
  assert.match(source, /STUDY_CONDITIONS\[LATIN_SQUARE/);
  assert.deepEqual(Object.fromEntries(["set1", "set2", "set3"].map((set) => [set, comprehension.filter((item) => item.imageSet === set).length])), { set1: 7, set2: 7, set3: 7 });
});

test("preference flow uses all fixed conditions and logs randomized mappings", async () => {
  const source = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");
  const stimuliSource = await readFile(new URL("../lib/stimuli.ts", import.meta.url), "utf8");
  assert.match(source, /state\.preferencePlan\[state\.preferenceIndex\]/);
  assert.match(stimuliSource, /return \[\.\.\.STUDY_CONDITIONS\]/);
  assert.match(source, /randomizedOrder,/);
  assert.match(source, /condition: item\.condition/);
  assert.match(source, /preferredCondition/);
  assert.match(source, /\["A", "B", "C"\]/);
  assert.doesNotMatch(source, /"D"/);
  assert.doesNotMatch(source, /spatialQuestions/);
  assert.match(source, /stimulus\.descriptions\[condition\]/);
  assert.doesNotMatch(source, /Text of Description|description-text-block/);
});

test("preference descriptions use one heading and a flat audio layout", async () => {
  const preferenceFlow = await readFile(new URL("../components/study/PreferenceFlow.tsx", import.meta.url), "utf8");
  const player = await readFile(new URL("../components/AudioDescriptionPlayer.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.match(preferenceFlow, /className="preference-description-card"/);
  assert.match(preferenceFlow, /<AudioDescriptionPlayer[\s\S]*embedded/);
  assert.match(player, /!embedded &&/);
  assert.equal((css.match(/\.question-card\s*\{/g) ?? []).length, 1);
  assert.equal((css.match(/\.audio-card\s*\{/g) ?? []).length, 1);
});

test("the study runs every active comprehension trial followed by 3 preference trials", async () => {
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const source = await readFile(new URL("../lib/stimuli.ts", import.meta.url), "utf8");
  const types = await readFile(new URL("../types/study.ts", import.meta.url), "utf8");

  assert.match(types, /StudyMode = "full-study"/);
  assert.match(app, /studyMode: "full-study"/);
  assert.doesNotMatch(app, /Conditions for this session/);
  assert.match(app, /\["A", "B", "C"\]/);
  assert.match(source, /stimulus\.role === "comprehension"/);
  assert.match(source, /getComprehensionStimuli\(\): Stimulus\[\] \{[\s\S]*return mainComprehensionStimuli/);
  assert.match(flow, /preferenceStimuli\.length \? "preference" : "interview"/);
  assert.match(app, /Study task: \{mainComprehensionStimuli\.length\} comprehension trials and \{preferenceStimuli\.length\} preference trials/);
});

test("exports include randomized order and verbal and internal Likert values", async () => {
  const source = await readFile(new URL("../lib/export.ts", import.meta.url), "utf8");
  assert.match(source, /randomizedOrderJson/);
  assert.match(source, /overallSceneClarityLabel/);
  assert.match(source, /overallSceneClarity\?\.value/);
  assert.match(source, /spatialAccuracyScore/);
  assert.match(source, /spatialEligibleQuestionCount/);
  assert.match(source, /intrinsicAccuracyProportion/);
  assert.match(source, /absoluteAccuracyProportion/);
  assert.match(source, /baselineSpatialExpressionCount/);
  assert.match(source, /spatialSpatialExpressionCount/);
  assert.match(source, /spatialKendallTau/);
  assert.match(source, /"spatialExpressionCount"/);
  assert.match(source, /spatialExpressionCount: response\.spatialExpressionCount/);
  assert.match(source, /"complexityScore"/);
  assert.match(source, /complexityScore: response\.complexityScore/);
  assert.match(source, /descriptionACondition/);
  assert.match(source, /descriptionCCondition/);
  assert.match(source, /rankingThird/);
  assert.match(source, /playbackEventsJson/);
});

test("researcher dashboard focuses on current comprehension and presented descriptions", async () => {
  const analysis = await readFile(new URL("../lib/analysis.ts", import.meta.url), "utf8");
  const dashboard = await readFile(new URL("../components/AnalysisDashboard.tsx", import.meta.url), "utf8");
  assert.match(analysis, /current-schema-v15-balanced-three-condition-within-session/);
  assert.match(dashboard, /currentStudySessions\(records\)/);
  assert.match(dashboard, /analyzeStudyRecords\(selectedRecords\)/);
  assert.match(dashboard, /Results by ordering condition/);
  assert.match(dashboard, /Mean spatial expressions/);
  assert.match(dashboard, /Mean words/);
  assert.match(dashboard, /Fatigue across trials/);
  assert.match(dashboard, /Free recall/);
  assert.match(dashboard, /researcherInterviewNotes/);
  assert.doesNotMatch(dashboard, /Baseline spatial expressions|Kendall|Complexity score|Preference results|Include spatial-question scores/);
});

test("expected speech interruptions do not display playback errors", async () => {
  const source = await readFile(new URL("../lib/audio.ts", import.meta.url), "utf8");
  assert.match(source, /event\.error === "interrupted" \|\| event\.error === "canceled"/);
  const interruptionGuard = source.indexOf('event.error === "interrupted"');
  const visibleError = source.indexOf("onError?.(`Speech failed:");
  assert.ok(interruptionGuard > -1 && interruptionGuard < visibleError);
});

test("comprehension audio remains available with only one replay", async () => {
  const player = await readFile(new URL("../components/AudioDescriptionPlayer.tsx", import.meta.url), "utf8");
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  assert.match(player, /onClick=\{\(\) => play\(false\)\} disabled=\{locked \|\| playing \|\| hasCompleted\}/);
  assert.doesNotMatch(player, /\{description\}<\/p>|description-transcript/);
  assert.match(flow, /maxReplays=\{1\}/);
  assert.match(flow, /<AudioDescriptionPlayer[\s\S]*<section className="question-card"><h3>Scene recall/);
  assert.doesNotMatch(flow, /setAudioCompleted\(false\)/);
  assert.match(player, /onInterrupted: \(\) => settle\(event, "interrupted"\)/);
  assert.match(player, /"researcher-confirmed"/);
  assert.match(flow, /missingRequirements\.length/);
});

test("test mode can generate mock records and jump to the save page", async () => {
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const mock = await readFile(new URL("../lib/mockStudyData.ts", import.meta.url), "utf8");
  assert.match(app, /Generate mock data and go to save page/);
  assert.match(app, /createMockStudyData\(prepared\)/);
  assert.match(mock, /phase: "complete", testMode: true/);
  assert.match(mock, /activeComprehensionStimuli\.map/);
  assert.match(mock, /preferencePlan\.map/);
});

test("study requires recorded consent before participant setup and saving", async () => {
  const app = await readFile(new URL("../components/study/StudyApp.tsx", import.meta.url), "utf8");
  const types = await readFile(new URL("../types/study.ts", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/save-result/route.ts", import.meta.url), "utf8");

  assert.match(types, /\| "consent"/);
  assert.match(types, /acceptedAt: string/);
  assert.match(app, /Consent to Participate/);
  assert.match(app, /Participation is voluntary/);
  assert.match(app, /You may stop immediately if you feel uncomfortable/);
  assert.match(app, /phase: "setup",[\s\S]*accepted: true/);
  assert.match(route, /A valid consent record is required before saving study data/);
});


test("subjective feedback preserves both grouped scales and the original response keys", async () => {
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  const group = await readFile(new URL("../components/FeedbackRatingGroup.tsx", import.meta.url), "utf8");
  assert.match(flow, /"Very low", "Low", "Moderate", "High", "Very high"/);
  for (const key of ["overallSceneClarity", "spatialRelationsConfidence", "contentComprehension", "mentalDemand", "frustration"]) {
    assert.match(flow, new RegExp(key));
  }
  assert.match(group, /name=\{item.name\}/);
  assert.match(group, /checked=\{item.value === score\}/);
  assert.match(group, /required=\{required\}/);
  assert.match(group, /aria-label=\{.+item.question/);
  assert.match(group, /mode === "researcher-led"/);
  assert.match(group, /<LikertScale/);
});

test("comprehension validation is shown only after a blocked save attempt", async () => {
  const flow = await readFile(new URL("../components/study/ComprehensionFlow.tsx", import.meta.url), "utf8");
  assert.match(flow, /onSubmit=\{submit\} noValidate>/);
  assert.match(flow, /if \(!state.testMode && missingRequirements.length\) \{[\s\S]*setBlockedSaveAttempts[\s\S]*return;/);
  assert.match(flow, /required && blockedSaveAttempts > 0 && missingRequirements.length > 0/);
  assert.match(flow, /validationSummaryRef.current\?\.focus\(\)/);
  assert.match(flow, /<AccessibleButton type="submit">Save and continue<\/AccessibleButton>/);
});
