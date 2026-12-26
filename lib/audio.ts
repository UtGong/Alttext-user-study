export type SpeechVoiceOption = {
  name: string;
  lang: string;
  voiceURI: string;
  label: string;
  quality: "enhanced" | "network" | "standard";
};

export type SpeechCompletionSource = "browser" | "timer-fallback";

export const QUESTION_AUDIO_STARTING_EVENT = "question-audio-starting";
export const SPEECH_INPUT_STARTING_EVENT = "speech-input-starting";

export function isSpeechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

// Voice names and availability are provided by the browser/operating system.
// Prefer explicitly enhanced voices; network voices are a useful alternative,
// but are not necessarily neural voices.
function voiceQuality(voice: SpeechSynthesisVoice): SpeechVoiceOption["quality"] {
  if (/\b(natural|neural|enhanced|premium)\b/i.test(voice.name)) return "enhanced";
  if (voice.localService === false || /\bGoogle\b/i.test(voice.name)) return "network";
  return "standard";
}

export function getAvailableVoices(): SpeechVoiceOption[] {
  if (!isSpeechSupported()) return [];
  const ranks = { enhanced: 0, network: 1, standard: 2 };
  return window.speechSynthesis.getVoices()
    .filter(voice => /^en(?:[-_]|$)/i.test(voice.lang))
    .sort((a, b) =>
      ranks[voiceQuality(a)] - ranks[voiceQuality(b)] ||
      Number(/^en[-_]US$/i.test(b.lang)) - Number(/^en[-_]US$/i.test(a.lang)) ||
      Number(b.default) - Number(a.default) ||
      a.name.localeCompare(b.name)
    )
    .map(voice => ({
      name: voice.name,
      lang: voice.lang,
      voiceURI: voice.voiceURI,
      label: `${voice.name} (${voice.lang})`,
      quality: voiceQuality(voice)
    }));
}

function getSelectedVoice(voiceURI?: string): SpeechSynthesisVoice | null {
  if (!isSpeechSupported() || !voiceURI) return null;
  return window.speechSynthesis.getVoices().find((voice) => voice.voiceURI === voiceURI) ?? null;
}

function estimateSpeechDurationMs(text: string, speed: number) {
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const estimatedMs = wordCount / (165 * Math.max(speed, 0.5)) * 60 * 1000;
  return Math.max(2500, Math.min(estimatedMs + 1200, 120000));
}

// Retain the utterance and its settlement callback. Some browser speech engines
// omit cancellation/end events when question audio or voice input interrupts it.
let interruptActive: (() => void) | undefined;
let activeUtterance: SpeechSynthesisUtterance | undefined;

export function stopSpeech() {
  interruptActive?.();
  if (isSpeechSupported()) window.speechSynthesis.cancel();
}

export function speakText({
  text, speed, voiceURI, onStart, onEnd, onError, onInterrupted, onUnconfirmed
}: {
  text: string;
  speed: number;
  voiceURI?: string;
  onStart?: () => void;
  onEnd?: (source: SpeechCompletionSource) => void;
  onError?: (message: string) => void;
  onInterrupted?: () => void;
  onUnconfirmed?: () => void;
}) {
  if (!isSpeechSupported()) {
    onError?.("Speech synthesis is not supported in this browser.");
    return;
  }

  const cleanedText = text.trim();
  if (!cleanedText) {
    onError?.("There is no description text to play.");
    return;
  }

  stopSpeech();

  let utterance: SpeechSynthesisUtterance;
  try {
    utterance = new SpeechSynthesisUtterance(cleanedText);
    const selectedVoice = getSelectedVoice(voiceURI);
    utterance.rate = speed;
    utterance.pitch = 1;
    utterance.volume = 1;
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    } else {
      utterance.lang = "en-US";
    }
  } catch {
    onError?.("Speech could not be prepared. Try another browser or voice.");
    return;
  }

  let finished = false;
  let fallbackTimer: number | undefined;
  const estimate = estimateSpeechDurationMs(cleanedText, speed);
  const startedAt = Date.now();

  function settle(callback?: () => void) {
    if (finished) return;
    finished = true;
    if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    if (interruptActive === interrupt) {
      interruptActive = undefined;
      activeUtterance = undefined;
    }
    callback?.();
  }

  function interrupt() {
    settle(onInterrupted);
  }

  function checkFallback() {
    if (finished) return;
    // Never call an utterance complete while the browser still reports speech.
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      if (Date.now() - startedAt < Math.max(estimate * 3, 30000)) {
        fallbackTimer = window.setTimeout(checkFallback, 2000);
        return;
      }
      settle(onUnconfirmed);
      window.speechSynthesis.cancel();
      return;
    }
    settle(() => onEnd?.("timer-fallback"));
  }

  interruptActive = interrupt;
  activeUtterance = utterance;
  utterance.onend = () => settle(() => onEnd?.("browser"));
  utterance.onerror = (event) => {
    if (event.error === "interrupted" || event.error === "canceled") {
      interrupt();
      return;
    }
    settle(() => onError?.(`Speech failed: ${event.error}. Try the system default voice or another browser.`));
  };

  fallbackTimer = window.setTimeout(checkFallback, estimate);
  try {
    // Use the retained reference so an asynchronous speech engine cannot lose it.
    window.speechSynthesis.speak(activeUtterance);
    if (!finished) onStart?.();
    window.setTimeout(() => {
      if (!finished && window.speechSynthesis.paused) window.speechSynthesis.resume();
    }, 50);
  } catch {
    settle(() => onError?.("Speech could not be started. Try another voice or browser."));
  }
}
