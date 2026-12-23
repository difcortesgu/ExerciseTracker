# Sprint 3 — QA report and phone checklist

QA run on `main` at HEAD cd8343d (2026-12-23). Gates were run by the main session (344 suites, 3494 tests, thresholds met). QA re-ran only `tsc`, `lint`, `expo-doctor` and three jest files as evidence.

## 1. Check results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean (0 warnings) |
| `npx expo-doctor` | 19/20. **1 check failed**: "packages match versions required by installed Expo SDK". 11 packages are behind the SDK 58 patch set: expo-router 58.0.34 (want ~58.1.2), react-native-screens 4.30.1 (~4.31.0), expo 58.1.1 (~58.1.5), expo-file-system, expo-linking, expo-splash-screen, expo-sqlite, expo-status-bar, react-native 0.88.1 (0.88.2), react-native-worklets, jest-expo. None of these are the four new cue packages. Fix: `npx expo install --check`, then re-run the gate; owner main session / architect. Not blocking for Expo Go, but release builds should not ship on mismatched versions. |
| jest (evidence) | `demo-workout.acceptance.test.tsx`, `use-leave-confirmation.test.tsx`, `workout-session-lifecycle.test.ts`: 3 suites, 16 tests passed |
| Stryker (S3-23) | **Skipped by the user's decision (2026-12-23); the workout-domain and pending exercises-domain mutation runs move to BACKLOG.md.** |

Main-session notes verified:
- S3-22 background scenario closes the Done sheet first (`demo-workout.acceptance.test.tsx:107-113`), consistent with S3-19 (the sheet stays open until the next work step; it does not close on its own on return). Valid.
- `useLeaveConfirmation` ignores a confirm when nothing is blocked (`use-leave-confirmation.ts` `confirm`, test line 98) and has `ask()` / `leaveAfterConfirm` (test line 110, 123; used at `player-screen.tsx:95-106`). Valid.
- core-dev's after-green branch tests are disclosed in the TDD evidence of `sprint-3.md` (line 443). Noted, no action.

Observation (not a fail): `player-texts.ts:37` has a `switch (step.kind)`; this is the presentation text table T3 allows ("wording lives in text tables keyed by kind"), not engine logic. The DoD line "no step-kind switch outside the registry" is met for the engine.

## 2. Acceptance criteria

Legend: pass = proven by code/test named; FAIL = not met; (device) = also has a part only the phone can show (listed in the checklist).

| Story | Verdict | Evidence / reason |
|---|---|---|
| S3-02 Leave guard | pass | `use-leave-confirmation.test.tsx` (8 tests); used by `exercise-form-editor.tsx:122`, `routine-editor-view.tsx:90`, `player-screen.tsx:95`; no `BackHandler`, `DiscardDialog` or `beforeRemove` left in `src`/`app`; player does not ask once finished (`player-screen.test.tsx:224`) |
| S3-03 GetWorkoutPlan | pass | `get-workout-plan.test.ts` (ready, single lookup, archived, Draft notReady+log, notFound, storage and lookup failures) |
| S3-04 Timeline, step kinds | pass | `timeline.test.ts`, `step-kind.test.ts:56` (fake extra kind); no step-kind `switch` in engine (grep) |
| S3-05 Plan to timeline | pass | `plan-to-timeline.test.ts:21` (12 steps), `:83` (fast-check length + 1) |
| S3-06 Timer engine | pass | Example tests in `timer-engine.test.ts`; fast-check properties (B3-1 fix) in `timer-engine.properties.test.ts`: remaining never increases, elapsed + remaining = duration, `advanceTo` idempotent, t1-then-t2 = straight to t2, Done-at-once run lasts the sum of timed durations, step index inside the timeline. Each seen red against a temporary engine break, then restored |
| S3-07 Commands | pass | Example tests in `timer-engine-commands.test.ts`; fast-check command-sequence properties (B3-1 fix) in `timer-engine-commands.properties.test.ts`: replay of the log equals the incremental state, active + paused time = workout time, timing frozen while paused, rejected commands return `workout.commandNotAllowed` exactly when not allowed and leave the state unchanged. Each seen red against a temporary engine break |
| S3-08 Position, progress | pass | `position.test.ts:20` (Step 7 of 11 · Round 2/3), `timer-engine-progress.test.ts` (completed 1, ended keeps value, paused excluded). "Never decreases except after back" is checked by example only |
| S3-09 Engine events | pass | Example tests in `timer-engine-events.test.ts`; fast-check properties (B3-1 fix) in `timer-engine-events.properties.test.ts`: StepStarted/StepCompleted pairing, WorkoutFinished once and last, events in time order. Each seen red against a temporary engine break |
| S3-10 Set logs, prefill | pass | `set-log.test.ts`, `set-log.properties.test.ts:43,64`, `set-log-prefill.test.ts` (chain, target first, RPE never, appended strategy) |
| S3-11 Session use cases | pass | `start-workout.test.ts` (notReady/notFound, alreadyRunning `:80`), `create-workout-session.test.ts` (ticker, advance, late tick, record on finish/end), `workout-session-logging.test.ts`, contract `test/contracts/workout/workout-session.contract.ts` |
| S3-12 Cue subscribers | pass | `cue-subscribers.test.ts` (A6 table per output), `cue-texts.test.ts`, `subscriber-decorators.test.ts` (isolation, logged once), `workout-registrations.test.ts:123` |
| S3-13 Audio, voice adapters | pass (device) | `expo-audio-cue-player.test.ts` (duck mode, preload, restart, errors), `expo-speech-synthesizer.test.ts` (en-US, stop first, errors), `cue-sound-assets.test.ts`. Device: audible beeps, ducking music, English voice, 3-2-1 lag (checklist D) |
| S3-14 Haptics, keep-awake | pass (device) | `expo-haptic-feedback.test.ts`, `expo-screen-keep-awake.test.ts`, `interval-ticker.test.ts`, `workout-registrations.test.ts:79`. Device: vibration, screen stays on (checklist D, E) |
| S3-15 Background and return | pass (device) | `workout-session-lifecycle.test.ts` (cues stop at once, rebuild, no sheets, paused stays paused, finish instant, no replay, keep-awake back), `react-native-app-lifecycle.test.ts`, acceptance `:107`. Device: real lock/unlock, killed app (checklist E) |
| S3-16 Workout tab | pass | `workout-screen.test.tsx` (list+estimate, drafts line, empty, Retry, confirm Start, route), `use-started-workout.test.tsx` and `player-screen.test.tsx:83` (not ready / not found), refresh on focus via `useRefreshOnReturn` (`use-startable-routines.ts`; shared hook, not asserted in the workout screen test itself) |
| S3-17 Player display | pass (device) | `step-display.test.tsx`, `player-texts.test.ts`, `player-screen.test.tsx:100,146,153` (announce once, hint). Dark theme asserted for colours (`step-display.test.tsx:90`). Device: contrast look, TalkBack, smooth countdown |
| S3-18 Player controls | pass (device) | `player-controls.test.tsx` (toggle, disabled+announced, large touch size), `player-screen.test.tsx:190-224` (End dialog texts, Android back, summary). `app-stack.tsx:31` (no header, no swipe-back) is untestable in Jest (noted in TDD evidence). Device: thumb reach |
| S3-19 Log sheet | pass | `set-log-sheet.test.tsx`, `rpe-chips.test.tsx`, `use-set-log-form.test.tsx`, `player-screen.test.tsx:236-295`, `workout-session-logging.test.ts:24,85`, `workout-session-lifecycle.test.ts:63` (no sheet stack). Not covering the Done button is by session closing the sheet at the next work step; layout itself is in the checklist |
| S3-20 Summary | pass | `workout-summary-view.test.tsx`, `player-screen.test.tsx:322-377` (Completed / Ended early, totals, edit, Done returns, no guard after finish); keep-awake released at finish `cue-subscribers.test.ts:107` |
| S3-21 DI and routes | pass | `workout-registrations.test.ts`, `composition-root.workout` tests; `app/(tabs)/index.tsx` and `app/workout/[routineId].tsx` are one-line re-exports; lint clean (no presentation import of infrastructure or cue modules) |
| S3-22 Demo acceptance | pass | `demo-workout.acceptance.test.tsx` (2 scenarios, 2 tests, passed in QA run): cue order, short beep count, RPE 8, 6 sets, total time, no cue in background and none replayed. TDD red evidence recorded in `sprint-3.md` "TDD evidence (ui-dev)" |

**Counts (S3-02 to S3-22, 21 stories):** pass 16, pass with device part 5 (S3-13, 14, 15, 17, 18), fail 0. S3-06, S3-07 and S3-09 were fail at the QA run and pass after the B3-1 fix (2026-12-23).

### Bugs (all three are missing tests, not wrong behaviour)

1. **Fixed (B3-1, 2026-12-23):** the 13 properties are in `timer-engine.properties.test.ts`, `timer-engine-commands.properties.test.ts` and `timer-engine-events.properties.test.ts` (arbitraries `test/builders/engine-script.arbitrary.ts`, runner `runScript` in `test/support/workout-engine.ts`); they found no engine bug. Original finding: S3-06 / S3-07 / S3-09: the fast-check property tests required by the ACs do not exist for the engine. Steps: grep `fc\.` in `src/modules/workout/domain/timer-engine*.test.ts` (no hits). Reason: only `set-log.properties.test.ts` and `plan-to-timeline.test.ts` use fast-check; the arbitrary `aWorkoutTimeline()` (`test/builders/timeline.arbitrary.ts`) is built but unused by any engine test. Send back to core-dev: add `timer-engine.properties.test.ts` with the listed properties (idempotent `advanceTo`, split advance equals direct advance, remaining never increases, elapsed + remaining = duration, sum of durations, step index within timeline, paused time not counted, replay equals incremental, StepStarted/StepCompleted pairing, one final WorkoutFinished). A property that fails may expose a real engine bug, so run it before the Stryker backlog item.

## 3. Phone checklist (S3-24)

**First, tell me:** phone model, Android version, Expo Go version (must be the SDK 58 one), and the release build numbers (the installed older build and the new one). Check Android Settings -> Text-to-speech has an English voice installed.

Run steps marked **[APK]** again in the release APK. Mark each step pass / fail; for a fail write what you saw. Note any cue lag you can notice (S3-13).

Prepare: have the "Demo circuit" routine (3 rounds of Pushups 40 s / rest 20 s / Squats 12 reps, plus 90 s rest between rounds). Create one Draft routine (for A2). Media volume at about 50 %.

### A. Workout tab (demo 1)
- A1. Open the Workout tab. Expected: a list of Ready routines with name and "about N min"; "Demo circuit" is there; no "Coming soon" text.
- A2. With a Draft routine existing, look under the list. Expected: a line like "1 routine needs fixing in Routines"; tapping it opens the Routines tab; the Draft is not in the list.
- A3. Edit a routine in the Routines tab (rename it), return to the Workout tab. Expected: the list shows the new name without restarting the app.
- A4. Tap Demo circuit. Expected: a confirmation with Start and Cancel. Cancel stays on the tab.
- A5. (Optional) Delete or break all Ready routines. Expected: "No ready routines yet" with a button to Routines.

### B. Demo journey (demo 2-6)
- B1. Tap Demo circuit, then Start. Expected: full-screen player (no tab bar, no header), "Get ready" with a 5 s countdown, voice "Get ready. First: Pushups", beeps at 3, 2, 1. The screen stays on.
- B2. Pushups 40 s. Expected: big digits counting down, "Round 1/3", "Step 1 of 11", progress bar, "Next: Rest 20 s". At 3-2-1 short beeps; at 0 a long beep, vibration and voice "Rest. Next: Squats".
- B3. Rest 20 s. Expected: the word "Rest" is shown (not only a colour), different look from work.
- B4. Squats 12 reps. Expected: no countdown, an elapsed time counting up, a large Done button, "12 reps". Tap Done. Expected: the 90 s rest starts at once and the log sheet opens over it with 12 reps prefilled (and a weight if the routine has one), the rest countdown visible behind it.
- B5. In the sheet choose RPE 8 (chips 6 to 10 plus "Lower") and tap Save. Expected: the sheet closes; the next steps continue.
- B6. In round 2 tap Pause for about 10 s. Expected: "Paused" is shown, voice says "Paused", the countdown is frozen. Tap Resume. Expected: voice "Go", countdown continues from the same value.
- B7. Skip the rest. Expected: the next step starts at once. Tap Back within 3 s of a new step: previous step restarts with full time. Tap Back after more than 3 s into a step: the current step restarts.
- B8. Finish the workout (tap Done on each Squats set; ignore or Close the sheets for sets 2 and 3). Expected: voice "Workout complete" and a success vibration; the summary shows "Completed", total, work, rest and paused time, 6 sets (3 Pushups, 3 Squats) with values (Squats set 1 shows RPE 8), and the note "Workouts are saved to your history from the next update".
- B9. Tap a set in the summary, change reps, Save. Expected: the value updates; an invalid value (for example RPE not allowed or negative weight) shows a message next to the field and saves nothing.
- B10. Tap Done on the summary. Expected: back on the Workout tab without a question. Open the player again: the old workout is gone.
- B11. Start again and tap End workout midway (or Android back). Expected: "End workout? Your n logged sets are shown in the summary." with Keep going / End. Keep going stays. End shows the summary marked "Ended early" and no voice. **[APK]** repeat B1-B8 and B11 in the release APK.

### C. Controls, one hand (S3-18)
- C1. Hold the phone in one hand only. Reach Pause/Resume, Skip, Back and Done with that thumb. Expected: all reachable and big enough to hit; "End workout" is clearly separate and hard to hit by accident.
- C2. While paused, check Done on a rep step. Expected: disabled (and announced as disabled by TalkBack).
- C3. Android back gesture or button during a workout. Expected: the "End workout?" question, never a silent leave. Swipe back from the edge should not leave either. (Verifies the stack options that Jest cannot test.)

### D. Sound, voice, vibration (S3-13, S3-14)
- D1. Play music in another app, start the workout. Expected: music gets quieter briefly at each beep or voice and comes back (Q11). Write down if instead it stops or is not lowered.
- D2. Beep timing: watch the display during a 3-2-1. Expected: the beep arrives within about a quarter second of the digit change. Write down the lag if you notice it.
- D3. Media volume at 0. Expected: no sound, vibration still at each step change.
- D4. Phone vibration disabled in system settings. Expected: no vibration, no crash.
- D5. If an English voice is not installed (only if you can remove it): Expected: beeps and vibration work, and the player shows "Voice cues unavailable on this phone"; the timer keeps running.
- D6. Voice texts to expect: "Pushups, 40 seconds", "Squats, 12 reps", "Rest. Next: Squats", "Paused", "Go", "Workout complete". Speaking a new cue should cut off the previous one, not queue.
- D7. Countdown smoothness: watch a 40 s step. Expected: updates every second without visible stutter.

### E. Screen, lock and background (S3-14, S3-15)
- E1. Set the phone screen timeout to the shortest (15 s). During a 40 s step do not touch the phone. Expected: the screen stays on, also while paused. After the summary appears, leave it for the timeout: the screen turns off normally again.
- E2. During a 90 s rest press the power button, wait about 30 s, unlock. Expected: no sound or vibration while locked; the player shows the right step and remaining time; no burst of old cues; no stack of log sheets.
- E3. Start a workout and switch to another app for longer than a whole step (for example 60 s during a 20 s rest and a timed step), then come back. Expected: the correct current step with the right remaining time; steps that ended are logged with prefill in the summary; if a rep step was reached it waits for Done; no sound replay; later cues work normally.
- E4. Pause the workout, go to the home screen, come back. Expected: still paused with the same remaining time.
- E5. Leave the app in the background longer than the whole remaining workout. Expected: the summary shows on return with the real finish time (not the return time).
- E6. Known limit: with a workout running, kill the app from the recents list and reopen. Expected: the workout is gone and the Workout tab shows its normal list (resuming is Sprint 4). Record as expected, not a failure.

### F. Looks, dark mode, TalkBack (S3-17)
- F1. Dark mode on: open the player, the sheet and the summary. Expected: dark theme; countdown, step name and buttons readable. Repeat in light mode.
- F2. TalkBack on: start the workout. Expected: each step change is announced once ("Rest, 20 seconds. Next: Squats"), the pause is announced, the countdown is not read every second.
- F3. TalkBack: swipe through the controls. Expected: Pause/Resume, Skip, Back, Done and End workout have clear labels; disabled ones are announced as disabled; RPE chips are labelled under "RPE".
- F4. Large font size in system settings. Expected: the player and the sheet are still usable (Done button not covered by the sheet).

### G. Release APK update (demo 8) **[APK]**
- G1. From the installed Build 6 use the in-app update to the new build. Expected: the update installs and the app starts.
- G2. Open Exercises and Routines. Expected: all exercises and routines from before are still there.
- G3. Run B1-B11 in the release APK; check that sounds, voice, vibration and keep-awake also work there (all four new Expo modules are bundled).

### H. Smoke
- H1. App starts without an error screen.
- H2. Each tab opens: Workout, Exercises, Routines, Progress, Settings.
- H3. Exercises: open one, open the new/edit form, type something and press back: "Discard changes?" appears (shared guard). Same for the routine editor.
- H4. Open and leave a workout; afterwards the tabs still respond (no frozen screen, no repeating sounds).

### Results (user fills in)
Phone model: ____  Android: ____  Expo Go: ____  Builds: ____  Failed steps: ____  Measured cue lag: ____
