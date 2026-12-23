# Researcher Checklist

## Before each participant

- Open the study interface in a supported browser.
- Enter the assigned participant number (1–10). Record which numbers have been used.
- Confirm the combined 21-trial comprehension and 3-trial preference workflow is active.
- Verify the group shown after entering the assigned code. P01–P04 use A, P05–P07 use B, and P08–P10 use C. The number also selects both artwork orders and each preference listening order. See the README for the researcher schedule.
- Confirm audio output device and volume.
- Confirm every selected image loads from its Show image button.
- Confirm microphone input and speech-to-text support if the participant wants to speak answers.
- Ask participant to select audio speed.
- Run the practice trial.
- Confirm whether the selected speed is comfortable.
- Confirm that the randomized image order is recorded in the saved study state.

## During the study

- If the browser fails to register a finished description, use the researcher listening-confirmation control only after verifying the participant heard it in full. If it was interrupted, retry the initial playback instead.
- The submission screen lists unfulfilled requirements. Preserve the current answers before refreshing. Already submitted trials remain in browser autosave.

- Do not reveal condition names to participants.
- Comprehension images appear in a randomized order for each participant.
- After each image, collect mental demand and frustration ratings.
- During preference trials, ask participants to play A, B and C in sequence on the first listen. Replays are unrestricted.
- Confirm that all three descriptions were played before the participant submits a preference.
- After each preference, ask the participant to explain the reason for their choice.
- Do not help answer comprehension questions.
- Record any accessibility issues or confusion.
- Ask participants to review speech-to-text answers before continuing; use headphones to prevent question audio from reaching the microphone.
- If the participant asks to stop, stop the session.

## After the study

- Complete final interview notes.
- Click Save result on the completion page and verify the saved record ID. Repeated saves of the same session do not create new records.
- Download the JSON backup if saving fails. Store any backup with approved study data.
- Check the saved assignment snapshot against the participant schedule and review any data quality flags.
- Verify the workload CSV contains one row per image with mental demand, frustration, condition, and display position.
- Verify comprehension exports contain session/trial IDs, selected conditions, canonical `spatialExpressionCount`, description metrics, and total accuracy. Frame and object-focus codes are unclassified pending review.
- Verify preference exports contain A/B/C condition mappings, exact description text, metrics, selected condition or no preference, replay counts, and playback events.
- Verify the Firestore receipt or the local backup before clearing the session.
- Clear session before the next participant.

## Test mode QA

- Enter `test` using the usual study setup.
- Confirm the test mode banner, then skip audio setup, practice, all 21 comprehension trials, all 3 preference trials and the final questions.
- Confirm the completion page shows Test mode and any exported record is marked `testMode: true`.
- Begin a separate numbered participant session for actual data collection.

## Accessibility QA before deployment

- Keyboard-only navigation.
- NVDA + Chrome.
- VoiceOver + Safari.
- Live transcription in the supported study browser, including denied microphone permission and unsupported-browser fallbacks.
- Browser zoom at 200%.
- High contrast mode.
- No mouse.
