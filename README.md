# BLV User Study Interface

This is a Next.js + TypeScript interface for a blind and low vision user study with three active image-description conditions:

1. No order: no explicit ordering constraint
2. Spatial (Depth): front-to-background ordering
3. Spatial (2D)

Researchers assign sequence group A, B, or C. Every participant completes all three conditions in one session; condition identities remain hidden from participants.

The interface is designed to be screen-reader accessible, keyboard-first, audio-first, and easy for researchers to run locally.

## Features

- Participant setup
- One combined comprehension and preference workflow
- A/B/C sequence-group counterbalancing across the three fixed conditions
- Audio speed selection before the real study
- Practice trial with speed confirmation
- 21 comprehension trials followed by 3 preference trials
- A Show image/Hide image control on every comprehension and preference trial
- Play/replay only during real trials
- No pause or speed adjustment during real trials
- Replay count logging
- Free recall response collection
- Optional live speech-to-text for open-ended responses, with editable transcripts
- Spatial relation questions
- Verbal Likert ratings with stable 1–5 analysis values
- Mental demand and frustration ratings after each image
- Three-description preference trials
- Final interview notes
- JSON export
- Comprehension CSV export
- Local autosave through `localStorage`
- Persistent randomized comprehension-image order
- Firebase schema versioning and response summaries

## Run locally

```bash
npm install
npm run dev
```

Open:

```text
http://localhost:3000
```

## Project structure

```text
blv-user-study-next/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── AccessibleButton.tsx
│   ├── AudioDescriptionPlayer.tsx
│   ├── LikertScale.tsx
│   ├── ProgressIndicator.tsx
│   └── RadioGroup.tsx
├── data/
│   └── stimuli.json
├── lib/
│   ├── audio.ts
│   ├── config.ts
│   ├── export.ts
│   └── stimuli.ts
├── types/
│   └── study.ts
├── README.md
└── RESEARCHER_CHECKLIST.md
```

## Stimulus data

Stimuli are stored in:

```text
data/stimuli.json
```

The December final set uses the artwork number from the study document as `rowIndex` and the permanent image UUID as the image ID. The active file has 21 comprehension and three preference artworks. Artwork 23 is stored separately in `data/reserve.json` and never enters the session. Each artwork has three descriptions and four keyed questions. Only comprehension trials present and score questions.

The final document supplies the text and spatial expression counts. Kendall’s τ is retained only for exact generation matches. Complexity scores require a matching UUID and target item set. The revised questions have no approved frame or object-focus coding, so those fields are marked unclassified. Use overall spatial accuracy until those labels are reviewed. The old question import script targets an earlier draft and should not be used to regenerate this release.

The interface currently uses browser text-to-speech for the descriptions. When real audio files are available, add audio file paths to the `audio` object for each condition and update `AudioDescriptionPlayer` to use native audio playback instead of `speechSynthesis`.

Image controls resolve each `imageFilename` under `public/images/`. Place the selected image
files there with their exact JSON filenames. An optional future `imageUrl` value overrides the
local path. Images are hidden by default, and missing files produce a participant-facing error.

Open-ended answer fields also offer optional browser speech recognition. Starting speech input stops text-to-speech playback, requests microphone access, and inserts recognized text into the editable answer field. The website does not retain microphone audio. Browser speech-recognition support varies, so typing and operating-system dictation remain available fallbacks.

## Per-session condition assignment

Randomly allocate one unused number from 1 through 10 to each participant. Enter just the number at setup. For example, 5, 05 and P05 all save as P05 and load the same schedule. The manual group selector is available only for custom test IDs. Reusing a number starts the same schedule, so track enrollment separately.

| Group | Participant codes | Set 1 | Set 2 | Set 3 |
| --- | --- | --- | --- | --- |
| A | P01–P04 | No Order | Spatial 2D | Spatial Depth |
| B | P05–P07 | Spatial 2D | Spatial Depth | No Order |
| C | P08–P10 | Spatial Depth | No Order | Spatial 2D |

- Set 1 includes 02, 04, 09, 10, 11, 14 and 21.
- Set 2 includes 01, 03, 07, 12, 15, 18 and 24.
- Set 3 includes 05, 06, 08, 13, 19, 20 and 22.

Each set has 14 Yes and 14 No keys. Each participant receives 21 shuffled trials with one description per artwork and seven trials per condition. Artwork and listening orders are preassigned in `data/participantSchedules.json`. Each condition occupies each listening position once for every participant. Across all ten numbers each preference artwork occurs in each trial slot three or four times, and each condition occupies each listening position three or four times per artwork. Both schedules persist on refresh. Version 15 uses a separate browser storage key. Finish older sessions in their original version before switching.

## Preference schedule for researchers

Each entry shows the artwork number followed by the conditions for the first listen to A, B and C in order. N means No Order, 2 means Spatial 2D and D means Spatial Depth. Keep this reference hidden during participant sessions.

| ID | Group | Trial 1 | Trial 2 | Trial 3 |
| --- | --- | --- | --- | --- |
| P01 | A | 16 (D → 2 → N) | 25 (N → D → 2) | 17 (2 → N → D) |
| P02 | A | 16 (D → N → 2) | 17 (2 → D → N) | 25 (N → 2 → D) |
| P03 | A | 25 (2 → D → N) | 16 (N → 2 → D) | 17 (D → N → 2) |
| P04 | A | 17 (N → 2 → D) | 25 (D → N → 2) | 16 (2 → D → N) |
| P05 | B | 25 (N → 2 → D) | 17 (2 → D → N) | 16 (D → N → 2) |
| P06 | B | 16 (2 → D → N) | 25 (D → N → 2) | 17 (N → 2 → D) |
| P07 | B | 17 (D → N → 2) | 16 (N → 2 → D) | 25 (2 → D → N) |
| P08 | C | 17 (N → D → 2) | 25 (2 → N → D) | 16 (D → 2 → N) |
| P09 | C | 16 (2 → N → D) | 17 (D → 2 → N) | 25 (N → D → 2) |
| P10 | C | 25 (D → 2 → N) | 16 (N → D → 2) | 17 (2 → N → D) |

## Audio behavior

Before the real study, participants select their preferred speed:

- 0.75x
- 1.0x
- 1.25x
- 1.5x
- 1.75x
- 2.0x

During real trials:

- Participants can play the description.
- Participants can replay the description.
- Participants cannot pause or change speed.
- The first full listen must complete before a replay is offered. If the first attempt is interrupted, it can be retried.
- Comprehension allows one voluntary replay. An interrupted replay does not invalidate a completed first listen.
- If the voice finished but the browser did not report completion, the researcher can confirm that the participant heard the entire description using the recovery button. Do not confirm if they did not hear it.
- Save and continue shows all missing requirements. Attempt outcomes, completion source and replay count are logged for analysis.

## Updated study procedure

- Comprehension order is pre-randomized by participant number. Sessions already underway retain the schedule saved in the browser.
- Every spatial question includes Yes, No, and Not sure. Not sure is stored as uncertain and is excluded from accuracy scoring.
- Experience ratings separately measure overall scene clarity, spatial-relationship confidence, and content comprehension.
- Mental demand and frustration are collected after each image for condition-by-condition comparison.
- In preference trials, the first listens follow A, B, C. Replays are unlimited. All three must be played before a preference is saved.
- Preference responses rank the three descriptions, with No preference available for the primary choice.
- The preference explanation is required and stored with playback events and replay counts.

## Test mode

Enter `test` in the Participant ID field (case-insensitive). Select a sequence group if desired and continue through audio setup and practice. Each comprehension and preference trial has a **Skip trial / continue** button at the top. The final interview can also be skipped. All fields and audio playback are optional in test mode. Test sessions are marked `testMode: true`, use unique session IDs, and are excluded from study analysis. Regular numbered participant sessions retain their assigned schedules and required responses.

## Data storage

The full study state is autosaved in the browser and submitted to Firestore when the researcher clicks Save result on the completion page. The current collection and browser storage key are unchanged.
New records use `storageVersion: 2`. They include the `assignment` snapshot with participant number, group, planned artwork numbers and conditions in order, planned A/B/C preference mappings, observed trial order and first playback events, and schedule validation flags. Any mismatch is retained for researcher review. The original responses and full presented descriptions remain unchanged. Word counts are saved alongside spatial-expression counts and tau for newly completed trials.
Saving is idempotent per session: repeated submission of the same data returns the original receipt. A changed submission for an already saved session is rejected rather than overwriting existing responses. Older timestamp-based records are still readable. If a save fails, retry or download the JSON backup on the completion page before clearing the browser session. Keep backups with the approved study data.
Version 15 records identify the combined workflow and include the balanced three-condition assignment,
session and composite trial IDs, exact presented text, description metrics, ordered playback
events, overall and intrinsic/absolute accuracy, response timing, workload responses, and complete
preference mappings. Each comprehension trial records `spatialExpressionCount` as the canonical count for
the description actually presented.
Description metrics are exported as study metadata and are never shown to participants.

The home page also contains a researcher-only data viewer. Set a strong, private
`RESEARCHER_ACCESS_KEY` environment variable on the server and enter that same key in the
researcher panel to fetch all Firestore records. Do not expose this value through a
`NEXT_PUBLIC_` environment variable.

Researchers fetch protected records from the home page and are then routed to `/analysis`,
where they can select which participant records to include. The dashboard summarizes spatial accuracy,
uncertainty, experience ratings, workload, timing, replays, preferences, complexity, frame of
reference, and object focus. It also provides downloads for the raw records and computed
analysis as JSON. Free-recall and interview text remains available for manual qualitative coding.

## Accessibility design notes

The interface intentionally uses native controls:

- `button`
- `input`
- `textarea`
- `fieldset`
- `legend`
- radio groups

The UI avoids drag-and-drop, hover-only interaction, hidden custom widgets, and mouse-only flows.

## Researcher notes

Before running a real study, manually verify:

1. Spatial questions are correct for each image.
2. The 21 comprehension stimuli are final and have three validated descriptions each.
3. The 3 preference stimuli and their three available source conditions are final.
4. The text-to-speech voice is acceptable, or replace TTS with recorded audio files.
5. Exported JSON/CSV contains the fields needed for analysis.
6. The interface has been tested with keyboard only and at least one screen reader.
