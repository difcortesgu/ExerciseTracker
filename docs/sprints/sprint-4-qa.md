# Sprint 4 — QA (S4-23)

Commit under test: 76ce35d (full gate green: 405 suites, 4082 tests, thresholds met). Method: ACs checked against tests and source; targeted run of 11 suites (demo acceptance, session background, resume, resume prompt, quick workout screen, history screens, lock-screen cues section): 116 tests pass. Stryker was **not run** (user decision 2026-12-23; B3-2/B3-3 stay in the backlog). No automated end-to-end tests exist; the phone checklist below replaces them.

## 1. Acceptance criteria

Legend: **pass** = proven by tests/source, **pass+dev** = proven in Jest against fakes and also covered by the phone checklist (real OS behaviour), **dropped** = removed by user decision.

| Story | AC | Result | Evidence |
|---|---|---|---|
| S4-01 | ADR-007 records module edges, tables, planner/port, Interfaces, stubs, contract suites | pass | `docs/adr/007-sessions-history-background.md` exists; Interfaces filled in sprint-4.md; contracts in `test/contracts/**`. ADR is not yet "Accepted" (S4-24, architect) |
| S4-01 | `history` registered in the module allowlist, public indexes only | pass | lint green in the gate; `test/toolchain` boundary tests |
| S4-02 | `workout/application` grouped into `session/ cues/ ports/`, no behaviour change | pass | folders `application/{session,cues,ports,background,quick,resume}`; suites unchanged and green |
| S4-03 | Set-log book in domain, 100 % cover + properties | pass | `workout/domain/set-log-book.ts`, `set-log-book.test.ts`, `set-log-book.properties.test.ts` |
| S4-03 | Per-event `fresh` flag, session tests unchanged | pass | `cues/stale-events.test.ts`, `workout-session-logging.test.ts` |
| S4-04 | One `isPlayedStep` / `nextPlayedStep` in `position.ts` | pass | `workout/domain/position.ts`, `position.test.ts`; gate green |
| S4-05 | `workout/index.ts` trimmed to cross-module symbols | pass | tsc + lint green in the gate |
| S4-06 | `buildSessionRecord` returns immutable record with id, routine snapshot, instants, end reason, durations, set logs | pass | `session-record.test.ts`: "records id, routine snapshot…", "measures total, active…", "is immutable" |
| S4-06 | Set-log names are PLAN §3 names in canonical units | pass | `session-record.test.ts`: "keeps every set log as given (PLAN §3 names)" |
| S4-07 | Save/load round trip equal, shared contract with fake | pass | `test/contracts/history/session-repository.contract.ts`; `sqlite-session-repository.test.ts`, `in-memory-session-repository.test.ts` |
| S4-07 | Update/delete one log changes only that log; session delete removes logs | pass | same contract suite; `session-writes.test.ts` |
| S4-07 | Migration on empty DB and on Sprint 1-3 data | pass | `history-migration.test.ts`: "creates both tables…", "upgrades a Sprint 3 database and keeps…" (real upgrade over an old release APK: device, H4) |
| S4-07 | Storage failure gives `history.storage` Result | pass | `sqlite-session-repository.test.ts:65` |
| S4-08 | Finished/ended workout saved once (idempotent), journal removed | pass | `workout-session-saving.test.ts`: "saves the record once…"; `workout-session-journal.test.ts`: "removes the journal once the record is saved"; `session-writes.test.ts` "recorded once, also on retry" |
| S4-08 | Save fails: summary kept, error shown, journal kept, retry | pass | `workout-session-saving.test.ts`: "keeps the summary and shows a failed save…", "saves the same record again on retry"; journal test "keeps the journal when the save fails" |
| S4-09 | Journal persisted before command returns | pass | `workout-session-journal.test.ts`: "appends every accepted command before dispatch returns…" |
| S4-09 | `ResumeWorkout` replay + advanceTo(t), set logs kept, notifications re-planned | pass+dev | `resume-workout.test.ts`: "rebuilds the session at clock.now()…", "cancels the notifications planned before the kill…"; `replay-timed-journal.test.ts` |
| S4-09 | Journal older than limit offered as ended early | pass | `resume-workout.test.ts`: "marks a journal older than RESUME_LIMIT as stale", "saves a stale one as ended early…"; `resume-prompt.test.tsx` |
| S4-09 | Corrupt journal: explicit error, no crash, discardable | pass | `resume-workout.test.ts`: "passes a corrupt or unreadable journal on"; `resume-prompt.test.tsx`: "says the saved workout cannot be read and lets the user discard it" |
| S4-10 | `LastSessionPrefill` fills empty fields from same step, order targets, previous, last | pass | `set-log-prefill.test.ts`: "fills empty fields from the same step of the last session…", "comes after the target and previous-set links" |
| S4-10 | No previous session: Sprint 3 behaviour | pass | `set-log-prefill.test.ts`: "changes nothing without a last session" |
| S4-10 | Skipped log gives no values | pass | `set-log-prefill.test.ts`: "takes nothing from a skipped log" |
| S4-11 | One entry per upcoming phase change, none past, bounded, none after end | pass | `plan-notifications.test.ts`: "turns each upcoming phase change…", "is bounded by the window", "says Workout complete" |
| S4-11 | Rep-based "until done": nothing after, previous body says so | pass | `plan-notifications.test.ts`: 'says "until done"…' |
| S4-11 | Paused: empty plan | pass | `plan-notifications.test.ts`: "is empty while paused" |
| S4-11 | Properties: strictly increasing, match engine boundaries | pass | `upcoming-phase-changes.test.ts` (fast-check) |
| S4-12 | Adapter: channel once, exact-instant, sound + vibration; cancelAll removes all; shared contract | pass+dev | `expo-notifications.test.ts` (channel, exact instant, cancel); `test/contracts/notification-scheduler.contract.ts`. Real delivery: device (D1-D8) |
| S4-12 | Permission `granted/denied/blocked` as state, `status()` no prompt | pass+dev | `expo-notifications.test.ts`: "reads not asked yet as denied without prompting", "answers blocked…"; contract suite. Real dialog: device (B1-B5) |
| S4-13 | Background schedules; pause/end cancels | pass | `workout-session-background.test.ts`: "schedules the upcoming phase changes…", "schedules nothing while paused", "cancels pending notifications when the session is disposed" |
| S4-13 | Return: cancel all, `advanceTo(now)`, ticker restarts, no replayed cues | pass+dev | `workout-session-background.test.ts`: "cancels everything on return, catches up silently…"; "notes that the cues ran out…" (device D6) |
| S4-13 | Setting off / no permission: nothing scheduled, `backgroundCues: off`, no prompt from workout | pass | `workout-session-background.test.ts`: "schedules nothing when lock-screen cues are off…"; "reads a failing setting as off on return" |
| S4-13b | Off by default, stored in settings table, one migration | pass | `sqlite-lock-screen-cues-store.test.ts`, `lock-screen-cues-section.test.tsx` "is off on a fresh install…" |
| S4-13b | Explanation before dialog; granted stores on; denied/blocked stays off with hint | pass+dev | `lock-screen-cues-section.test.tsx`: "turns on when Android allows…", "reads off with the hint when Android blocks…" (device B1-B5) |
| S4-13b | Revoked permission: toggle off with hint in Settings and workout | pass+dev | `lock-screen-cues-section.test.tsx`: "…revoked the permission (denied)"; `workout-session-background.test.ts` (device B5) |
| S4-14 | `ListSessions` newest first, paged, summary fields | pass | `list-sessions.test.ts`; `history-screen.test.tsx` paging tests |
| S4-14 | `GetSession` full record or `history.notFound` | pass | `get-session.test.ts`; `history-errors.test.ts` |
| S4-14 | `UpdateSetLog` validated, only that log's editable fields; invalid lists fields | pass | `update-set-log.test.ts`: "replaces only the values…", "rejects invalid values with every field" |
| S4-14 | `DeleteSetLog` / `DeleteSession`; last log leaves session | pass | `session-writes.test.ts`; `session-detail-screen.test.tsx`: "says no sets are left after the last one is deleted…" |
| S4-14 | `SessionChanged` published | pass | `session-changes.test.ts`, `update-set-log.test.ts` ("publishes setLogUpdated"), `session-writes.test.ts` |
| S4-15 | Quick workout: no routine, add exercises ad hoc, sets, elapsed time, no plan | pass | `create-quick-workout-session.test.ts`: "starts empty with the elapsed time running…", "adds exercises once each…", "logs sets one after another…" |
| S4-15 | Saved via S4-08, same record shape, in journal/resume | pass | `create-quick-workout-session.test.ts`: "saves the record with every set, then clears the journal", "restores a finished quick workout…"; `resume-workout.test.ts`: "resumes as a quick workout…" |
| S4-16 | History tab list: newest first, name/date/duration/count, Ended early badge, paging | pass | `history-screen.test.tsx`: "lists the sessions newest first…", "marks a workout that ended early", "loads the next page…" (look: device) |
| S4-16 | Empty state points to Workout tab | pass | `history-screen.test.tsx`: "points to the Workout tab when there are no sessions" |
| S4-17 | Detail grouped by exercise with set log, work time, rest | pass | `session-detail-screen.test.tsx`: "shows the routine, how it ended, the totals and the sets grouped by exercise" |
| S4-17 | Edit in shared inputs, unit respected; invalid shows field errors | pass | `session-detail-screen.test.tsx`: "opens the shared set form…", "shows weights in the preferred unit", "shows the field errors…" |
| S4-17 | Delete log/session with confirm, return to list; leave guard | pass | `session-detail-screen.test.tsx`: "asks before deleting a set…", "asks before deleting the workout, then returns to the list", "asks before leaving with unsaved edits" |
| S4-18 | Quick workout screen: picker, log sheet, elapsed, Finish / End (confirm) | pass | `quick-workout-screen.test.tsx`: "adds an exercise from the library picker…", "finishes, shows the summary…", "asks before ending, then saves it as ended early", "asks before leaving… (Android back)" |
| S4-19 | "Resume workout?" with routine and elapsed time, Resume / Discard (confirm) | pass | `resume-prompt.test.tsx`: "asks Resume workout? with the routine name and the time so far", "asks again before discarding…" |
| S4-19 | Player note "Lock-screen cues are off" with link to Settings | pass | `player-screen.tsx:65-67`, `player-screen.test.tsx` |
| S4-20 | Summary reflects saved record, View in History opens detail, save error shows Retry | pass | `workout-summary-view.test.tsx`, `workout-summary-view.tsx:96` (Retry), `quick-workout-screen.test.tsx` "finishes, shows the summary saved to the history and opens it there" |
| S4-20 | Summary set edits use `UpdateSetLog` | **dropped** | User decision 2026-12-23: summary is read-only; corrections in History detail |
| S4-21 | DI tokens bound, routes thin, boundaries pass | pass | `src/core/di/history-registrations.test.ts`, `ports.test.ts` per layer; `app/history/[sessionId].tsx`, `app/workout/{quick,resume}.tsx`; lint green |
| S4-22 | Jest demo acceptance (steps 1, 4, 5, 6, plus 7) | pass | `src/modules/history/presentation/demo-sprint-four.acceptance.test.tsx` (3 tests: criterion 1; 4, 5, 6; 7) |
| S4-23 | This document and the phone run | **device** | Checklist below; results blank until the user runs it |
| S4-24 | ADR-007 Accepted with as-built, ADR-002 §7 timing recorded | pending | Architect, after the phone run (not a QA item) |

**Counts:** 52 pass (of which 11 also need a phone check, marked pass+dev), 0 fail, 1 dropped by decision (S4-20 summary edit), 1 device (S4-23 phone run), 1 pending architect (S4-24). 56 rows total.

Demo criteria 1-7 are covered in Jest (criteria 1, 4, 5, 6, 7 by the acceptance test; 2 by `player-screen.test.tsx`; 3 by `resume-workout.test.ts` + `resume-prompt.test.tsx`). Criterion 8 (release APK, timing trial) is device only.

## 2. Defects

No failing criterion and no production defect found.

Backlog candidates (not defects):
- **Quick-workout summary shows "Paused time 0 s"** (harmless: a quick workout has no pauses). Hide the row for quick workouts. Severity: cosmetic.
- ADR-007 status is still not Accepted until S4-24.

## 3. Phone checklist

**Before you start, please tell me:** phone model, Android version, Expo Go version, and the build numbers (release APK version name/code, and the previous release APK if you test an upgrade): ______________________

Legend: **[APK]** = repeat in the release APK. Run Expo Go first, then the APK. Install the previous release first for H4. A "Result" is pass / fail plus notes (for D-steps, record lateness in seconds).

### A. Smoke

| ID | Action | Expected | Result |
|---|---|---|---|
| A1 | Start the app [APK] | Opens without a red screen. Expo Go may print a push-notification warning at import; harmless | |
| A2 | Open every tab (Workout, Routines, Exercises, History, Settings, whichever the tab bar shows) [APK] | Each opens, no crash | |
| A3 | Switch the phone to dark mode, open History, a session detail, the quick workout, the resume prompt, Settings → Lock-screen cues [APK] | Text readable, no white flashes, correct contrast | |

### B. Settings → Lock-screen cues (demo 1, 2)

> **Known Expo Go limitation (2026-12-24):** in Expo Go, turning Lock-screen cues on logs "The notification permission could not be requested" (`setNotificationChannelAsync` rejected with a native `NullPointerException`), even with only name, importance and vibration set. The project's own expo-notifications 58.1.12 Android code has no such path; Expo Go runs its own built-in notification module that scopes channels per project. Run sections B–D in the **release APK**; an Expo Go failure here is not a defect.

| ID | Action | Expected | Result |
|---|---|---|---|
| B1 | Fresh install, open Settings | Lock-screen cues is off, one-line explanation, no hint [APK] | |
| B2 | Turn it on, allow the Android dialog | One-line explanation shown first, then the system dialog; toggle stays on | |
| B3 | Turn it off, then on again, tap Don't allow | Toggle is off, hint on how to enable notifications in Android settings | |
| B4 | Deny twice (Android stops asking), turn on again | Toggle off, hint shown (no dialog = blocked state) | |
| B5 | Turn on and allow; then in Android Settings → Apps → Exercise Tracker → Notifications switch them off; return to the app; open Settings, then start a workout | Toggle reads off with the hint; player says "Lock-screen cues are off" | |
| B6 | With the toggle off, start a routine | Workout runs in the foreground; player shows "Lock-screen cues are off" with Open Settings link; the link opens Settings | |

### C. Lock-screen cues over a workout (demo 1) [APK]

| ID | Action | Expected | Result |
|---|---|---|---|
| C1 | Cues on and allowed. Start a routine with 60 s rest; lock the phone during a rest | At the end of the rest a notification arrives with sound and vibration (channel `workout-cues`; check Android Settings → Notifications → Exercise Tracker lists "workout-cues" at high importance); text like "Go: Squats" | |
| C2 | Stay locked through the next phase changes | Each phase change gives a notification ("Rest · 60 s", "Go: ...", "Workout complete" at the end) | |
| C3 | Unlock and open the app | Player shows the current step and a correct countdown; old cues are not replayed (no burst of sounds); notifications cleared | |
| C4 | Pause the workout, lock | No notification arrives while paused | |
| C5 | Routine with a rep-based "until done" step: lock during it | The notification before it says "until done"; nothing arrives after it | |

### D. ADR-002 §7 timing trial (20 phase changes, ~30 min, screen off) [APK]

Use a routine of about 30 min with at least 20 phase changes. Start it, lock the phone, put it down. Do not touch it. Note the exact planned time (from the player before locking, or the routine plan) and the time each notification appears.

| ID | Action | Expected | Result (lateness in s) |
|---|---|---|---|
| D1 | Phase changes 1-5 | Each notification within a few seconds of plan | |
| D2 | Phase changes 6-10 | same | |
| D3 | Phase changes 11-15 | same | |
| D4 | Phase changes 16-20 | same | |
| D5 | Note: `SCHEDULE_EXACT_ALARM` is not declared, Android may delay inexact alarms. Record max and median lateness and whether any notification was missing | Decision input for the development-build question (Sprint 6) | |
| D6 | Doze: lock the phone for 10+ min without charging or moving it, with a workout running | Notifications still arrive (record lateness); on unlock the player is correct | |
| D7 | Routine with more than 50 phase changes: lock for longer than the 50th change, unlock | Notice "Lock-screen cues ran out during this long workout"; player shows the right step | |
| D8 | Mute the phone (vibrate only) and lock during a rest | Vibration still happens on the cue | |

### E. Kill and resume (demo 3) [APK]

| ID | Action | Expected | Result |
|---|---|---|---|
| E1 | Start a routine, log a set, swipe the app away from recents mid-workout, wait 30 s, reopen | "Resume workout?" with routine name and elapsed time | |
| E2 | Tap Resume | Same step as before, time kept running, the logged set is still there; cues work again when you lock | |
| E3 | Repeat E1, tap Discard | Asks to confirm; Keep leaves the question; Discard drops the workout, app opens normally, no prompt on the next start | |
| E4 | Start a quick workout, add an exercise, log a set, swipe away, reopen | Prompt says "Quick workout"; Resume restores the exercise and set | |
| E5 | Android back on the "Resume workout?" prompt | Does not dismiss it (only goes back from the discard question) | |
| E6 | Journal older than 12 h: start a workout, swipe away, change the phone date +1 day (or wait), reopen | Offers "Save as ended early" (and Discard); saving puts it in History marked Ended early | |
| E7 | With no workout journal, open the link `exercisetracker://workout/resume` (adb: `adb shell am start -a android.intent.action.VIEW -d exercisetracker://workout/resume`) | No crash; goes to the Workout tab or shows nothing to resume | |
| E8 | Finish a workout then reopen the app | No resume prompt (journal removed on save) | |

### F. Finish and History (demo 4)

| ID | Action | Expected | Result |
|---|---|---|---|
| F1 | Finish a routine to the end [APK] | Summary shows saved state; **View in History** opens its detail; summary has no edit controls (by decision) | |
| F2 | Open the History tab | The workout is at the top with date, routine name, duration, set count | |
| F3 | Start another routine and End it early | Appears in History with an "Ended early" badge | |
| F4 | With 20+ sessions (or after many short runs) scroll to the bottom | More load; a failed page offers Retry (airplane mode is not needed, SQLite is local) | |
| F5 | Delete all sessions, open History | Empty state pointing to the Workout tab | |

### G. Session detail (demo 5) [APK]

| ID | Action | Expected | Result |
|---|---|---|---|
| G1 | Open a session | Routine, how it ended, totals, sets grouped by exercise with actual work and rest times; skipped sets marked and not editable | |
| G2 | Set weight unit to lbs in Settings; open a session | Weights shown in lbs | |
| G3 | Tap a set, change the weight (in the chosen unit), Save | List shows the new value in the chosen unit; the value is right after switching unit back | |
| G4 | Edit a set, enter an invalid value (e.g. negative reps) | Field errors shown, form stays open | |
| G5 | Edit a set, change a value, press back | Unsaved-edit prompt; Keep editing stays; Discard leaves | |
| G6 | Delete a set | Asks to confirm; Cancel/back keeps it; confirm removes it | |
| G7 | Delete every set of a session | Message that no sets are left; the session stays | |
| G8 | Delete the workout | Asks to confirm; returns to the History list, the row is gone | |

### H. Prefill, quick workout, upgrade (demo 6, 7, 8)

| ID | Action | Expected | Result |
|---|---|---|---|
| H1 | Run a routine, log weights/reps; finish. Start the same routine again; open the log sheet at the same step | Reps/weight prefilled from the last session where the earlier-priority links (targets, previous set) are empty; RPE not prefilled | |
| H2 | Workout tab → Quick workout [APK] | Starts empty, elapsed time running, Finish disabled | |
| H3 | Add two exercises from the library, log two sets of each | Next set prefilled from the previous one; Finish becomes enabled after the first set | |
| H4 | Finish; open History | "Quick workout" row at the top with duration and set count | |
| H5 | Start a quick workout, press the Android back gesture | "End workout?" question; No keeps going; End saves as Ended early | |
| H6 | Install this APK over the previous release APK that has data | All exercises, routines and settings still there; History tab empty, no crash | |
| H7 | In the APK, open the release manifest (Settings → Apps → Exercise Tracker → Permissions, or `aapt dump permissions app.apk`) | POST_NOTIFICATIONS present (Notifications can be allowed); `SCHEDULE_EXACT_ALARM` absent | |
| H8 | All of C, E, F, G above in the release APK | Same results as in Expo Go | |
