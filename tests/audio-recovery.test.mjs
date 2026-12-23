import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
function createAudioHarness() {
  const timers = new Map();
  let nextTimer = 0;
  let current;
  const engine = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [],
    speak: utterance => { current = utterance; engine.speaking = true; },
    // Simulate a browser which never delivers cancellation callbacks.
    cancel: () => { engine.speaking = false; },
    resume: () => {}
  };
  const window = {
    speechSynthesis: engine,
    setTimeout: callback => { timers.set(++nextTimer, callback); return nextTimer; },
    clearTimeout: id => timers.delete(id)
  };
  class Utterance {
    constructor(text) { this.text = text; }
  }
  const code = ts.transpileModule(readFileSync(new URL("../lib/audio.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", "window", "SpeechSynthesisUtterance", code)(
    require, module, module.exports, window, Utterance
  );
  return { ...module.exports, engine, current: () => current, timers };
}

test("starting question speech settles a description even without a browser cancel event", () => {
  const h = createAudioHarness();
  const events = [];
  h.speakText({text:"Description", speed:1, onInterrupted:()=>events.push("interrupted"),
    onEnd:()=>events.push("completed")});
  const oldUtterance = h.current();
  h.speakText({text:"Question",speed:1});
  assert.deepEqual(events, ["interrupted"]);
  oldUtterance.onend();
  assert.deepEqual(events, ["interrupted"]);
});

test("interrupted utterance can retry and complete", () => {
  const h = createAudioHarness();
  const events = [];
  const play = () => h.speakText({text:"Description",speed:1,
    onInterrupted:()=>events.push("interrupted"), onEnd:source=>events.push(source),
    onError:()=>events.push("failed")});
  play();
  h.current().onerror({error:"interrupted"});
  play();
  h.current().onend();
  assert.deepEqual(events, ["interrupted", "browser"]);
});

test("voice input cancellation cannot mark a description complete", () => {
  const h = createAudioHarness();
  const events = [];
  h.speakText({text:"Description",speed:1,onInterrupted:()=>events.push("interrupted"),onEnd:()=>events.push("completed")});
  h.stopSpeech();
  assert.deepEqual(events, ["interrupted"]);
  // The old native callback, if delayed, must not reopen the completed cancellation.
  h.current().onend();
  assert.deepEqual(events, ["interrupted"]);
});
