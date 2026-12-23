"use client";

import { useRef, useState } from "react";
import { AccessibleButton } from "@/components/AccessibleButton";
import { speakText, stopSpeech } from "@/lib/audio";
import type { AudioPlayEvent, AudioPlaybackOutcome, AudioCompletionSource } from "@/types/study";

type AudioDescriptionPlayerProps = {
  description: string;
  speed: number;
  voiceURI?: string;
  mode: "sample" | "practice" | "trial" | "preference";
  label?: string;
  embedded?: boolean;
  locked?: boolean;
  maxReplays?: number;
  onPlayed?: () => void;
  onReplay?: () => void;
  onPlaybackEvent?: (event: AudioPlayEvent) => void;
  onPlaybackSettled?: (event: AudioPlayEvent) => void;
  onEnded?: () => void;
};

export function AudioDescriptionPlayer({
  description, speed, voiceURI, mode, label = "description", embedded = false,
  locked = false, maxReplays, onPlayed, onReplay, onPlaybackEvent, onPlaybackSettled, onEnded
}: AudioDescriptionPlayerProps) {
  const [playCount, setPlayCount] = useState(0);
  const [replayCount, setReplayCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hasCompleted, setHasCompleted] = useState(false);
  const [status, setStatus] = useState("Not played yet.");
  const [errorMessage, setErrorMessage] = useState("");
  const lastAttempt = useRef<AudioPlayEvent | null>(null);

  const replayDisabled = playing || !hasCompleted ||
    (typeof maxReplays === "number" && replayCount >= maxReplays);

  function settle(event: AudioPlayEvent, outcome: AudioPlaybackOutcome, completionSource?: AudioCompletionSource) {
    if (lastAttempt.current?.playNumber !== event.playNumber) return;
    const settled: AudioPlayEvent = {
      ...event, outcome, settledAt: new Date().toISOString(),
      ...(completionSource ? { completionSource } : {})
    };
    lastAttempt.current = settled;
    onPlaybackSettled?.(settled);
    setPlaying(false);
    if (outcome === "completed") {
      setHasCompleted(true);
      setErrorMessage("");
      setStatus(`${label} ended.`);
      onEnded?.();
    } else if (outcome === "interrupted") {
      setStatus(`${label} playback interrupted.`);
    } else if (outcome === "unconfirmed") {
      setStatus(`The browser did not confirm that ${label} finished. Retry or ask the researcher to confirm playback.`);
    } else {
      setStatus(`${label} could not be played.`);
    }
  }

  function play(isReplay: boolean) {
    if (locked || playing || (isReplay ? replayDisabled : hasCompleted)) return;
    const event: AudioPlayEvent = {
      playedAt: new Date().toISOString(),
      playNumber: playCount + 1,
      isReplay
    };
    lastAttempt.current = event;
    setErrorMessage("");
    setPlaying(true);
    setStatus(`Playing ${label}.`);
    if (isReplay) {
      setReplayCount(count => count + 1);
      onReplay?.();
    }
    if (playCount === 0) onPlayed?.();
    setPlayCount(event.playNumber);
    onPlaybackEvent?.(event);

    speakText({
      text: description, speed, voiceURI,
      onStart: () => setStatus(`Playing ${label}.`),
      onEnd: source => settle(event, "completed", source),
      onInterrupted: () => settle(event, "interrupted"),
      onUnconfirmed: () => settle(event, "unconfirmed"),
      onError: message => {
        setErrorMessage(message);
        settle(event, "failed");
      }
    });
  }

  function confirmPlayback() {
    const event = lastAttempt.current;
    if (!event || hasCompleted || locked) return;
    if (!window.confirm("Researcher confirmation: Did the participant hear this entire description? Use this only if playback finished but the browser did not register it. This confirmation will be saved with the trial.")) return;
    if (playing) stopSpeech();
    settle(event, "completed", "researcher-confirmed");
  }

  const replayHelp =
    mode === "trial" && maxReplays === 1
      ? replayCount >= 1
        ? "The one allowed replay has been used."
        : "You may replay this description once after the first full listen."
      : mode === "preference"
        ? null
        : "Use this audio to confirm that the voice and speed are comfortable.";

  return (
    <section
      className={embedded ? "audio-player-embedded" : "card audio-card"}
      aria-label={embedded ? `${label} audio controls` : undefined}
      aria-labelledby={embedded ? undefined : `${label.replaceAll(" ", "-")}-heading`}
    >
      {!embedded && (
        <h3 id={`${label.replaceAll(" ", "-")}-heading`}>Audio {label}</h3>
      )}
      {replayHelp && <p className="help-text">{replayHelp}</p>}
      <div className="button-row">
        <AccessibleButton type="button" onClick={() => play(false)} disabled={locked || playing || hasCompleted}>
          {playCount > 0 && !hasCompleted && !playing ? `Retry ${label}` : `Play ${label}`}
        </AccessibleButton>
        <AccessibleButton type="button" variant="secondary" onClick={() => play(true)} disabled={locked || replayDisabled}>
          Replay {label}
        </AccessibleButton>
      </div>
      <p className="visible-status" aria-live="polite">{status}</p>
      {hasCompleted && <p className="help-text">Required listening completed.</p>}
      {mode === "trial" && maxReplays === 1 && playCount > 0 && (
        <p className="help-text">Replay used: {replayCount > 0 ? "Yes" : "No"}</p>
      )}
      {errorMessage && <p className="warning" role="alert">{errorMessage}</p>}
      {(mode === "trial" || mode === "preference") && playCount > 0 && !hasCompleted && (
        <div className="button-row">
          <AccessibleButton type="button" variant="secondary" disabled={locked} onClick={confirmPlayback}>
            Researcher: confirm listening completed
          </AccessibleButton>
          {playing && (
            <AccessibleButton type="button" variant="secondary" onClick={stopSpeech}>
              Stop playback / retry
            </AccessibleButton>
          )}
        </div>
      )}
    </section>
  );
}
