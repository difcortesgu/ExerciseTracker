# Sprint 4 — Background, sessions & history

**Status:** Done pending phone checklist (2026-12-23)
**Source:** `PLAN.md` §3 (SetLog) and §5 "Sprint 4"; `BACKLOG.md` epic E4 and carry-overs B3-6, B3-8, B3-9, B3-11; ADR-002 §5-7 (background), ADR-006 §2, §7, §9 (command log, prefill chain, lifecycle).

## Sprint goal

The user can lock the phone during a workout and still get a notification and vibration at each phase change; on return the player shows the right step. Every workout (finished or ended early) is saved with all set logs and actual work/rest times, a workout killed by Android can be resumed, and the user can browse the history, open a session, correct or delete set logs, delete sessions, start a free-form quick workout without a routine, and get set logs prefilled from the last session.

## Sprint demo criteria

1. In **Settings**, turn on **Lock-screen cues** (off by default) and allow the Android permission. Start a routine, lock the phone during a rest: a notification with sound and vibration arrives at the end of the rest and at each following phase change; unlock and the player shows the current step and a correct countdown.
2. With **Lock-screen cues** off (or the permission denied), the workout still runs in the foreground and the player says lock-screen cues are off, with a link to Settings.
3. Start a routine, swipe the app away mid-workout, reopen: "Resume workout?" restores the same step with time that kept running; **Resume** continues, **Discard** drops it.
4. Finish a workout: it appears at the top of the **History** tab with date, routine name, duration and set count. End another one early: it appears marked "Ended early".
5. Open a session: all set logs with actual work and rest times; edit a weight and delete one set log; delete a whole session (with confirmation).
6. Start the same routine again: set logs are prefilled from the last session.
7. Start a quick workout, add two exercises ad hoc, log sets, finish: it appears in History.
8. The same works in the release APK; the ADR-002 §7 notification-timing trial (device) is recorded.

## Conventions

- ACs are Given/When/Then; **(device)** marks ACs that only the phone checklist can check.
- Owners: core-dev (domain/application/infrastructure), ui-dev (presentation), architect (tooling/docs), qa-engineer (QA, phone checklist).
- **Session** = one saved workout (`WorkoutSession` record). **Journal** = the persisted plan snapshot plus command log of the workout in progress (ADR-006 §2). **Quick workout** = a session without a routine.

## Stories

### A. Carry-over and architecture (first; before persistence)

#### S4-01 — ADR-007: sessions, history, journal and background notifications
**Module:** docs, workout, history · **Owner:** architect
- **Given** Q1-Q10 are answered, **When** Phase 1 ends, **Then** ADR-007 records: the `history` module and its dependency edges, the session and journal tables and migration, the notification planner/port, the Interfaces section below is filled, and stub ports exist with contract suites named.
- **Given** the module allowlist, **When** `npm run lint` runs, **Then** `history` is registered and only imports public indexes.

#### S4-02 — Group `workout/application` into `session/`, `cues/`, `ports/` (B3-9)
**Module:** workout (application) · **Owner:** core-dev
- **Given** the existing suites, **When** files are moved and imports updated, **Then** no behaviour changes, all workout tests pass unchanged apart from import paths, and lint (boundaries) is green.

#### S4-03 — Set-log book moves to the domain (B3-6)
**Module:** workout (domain, application) · **Owner:** core-dev
- **Given** `session-set-logs.ts`, **When** moved to `workout/domain/set-log-book.ts`, **Then** it has 100 % coverage plus fast-check properties (latest log wins after Back; one log per step).
- **Given** a session event, **When** it is applied to the book, **Then** the session passes a per-event `fresh` flag instead of the stale-event rule, and the existing session tests still pass.

#### S4-04 — One `isPlayedStep` / `nextPlayedStep` (B3-8)
**Module:** workout (domain) · **Owner:** core-dev
- **Given** `position.ts`, **When** `isPlayedStep` and `nextPlayedStep` are exported there, **Then** `session-snapshot.ts`, `step-readings.ts` and `step-moves.ts` use them and the three private copies are gone, with unchanged test results.

#### S4-05 — Trim `workout/index.ts` exports (B3-11)
**Module:** workout (public API) · **Owner:** architect
- **Given** the consumers (`app`, `history`, `core`), **When** the index is trimmed, **Then** only symbols imported from another module are exported, and `tsc`, lint and tests are green. Done after S4-01 so the new `history` needs are known.

### B. Sessions, journal and prefill (workout / history, core-dev)

#### S4-06 — Session record (domain)
**Module:** workout (domain) · **Owner:** core-dev
- **Given** a finished timeline run with its set logs and command log, **When** `buildSessionRecord` runs, **Then** it returns an immutable `WorkoutSession` with id, routine snapshot (id and name, or none for quick), start and end instants, end reason (`completed` | `ended`), total and active duration, and every set log with actual work duration and rest taken.
- **Given** any record, **Then** set-log field names are the PLAN §3 SetLog names in canonical units (ADR-006 §7), with no reshaping.

#### S4-07 — Session repository: SQLite adapter and migration (Repository)
**Module:** history (application port, infrastructure) · **Owner:** core-dev
- **Given** a session, **When** saved and loaded, **Then** the round trip is equal (contract suite shared with the in-memory fake).
- **Given** a session with n set logs, **When** a log is updated or deleted, **Then** only that log changes; deleting a session removes its logs.
- **Given** an empty database, **When** the migration runs, **Then** the tables exist; on existing Sprint 1-3 data the migration keeps all data.
- **Given** a storage failure, **Then** an explicit `Result` error is returned (`history.storage`).

#### S4-08 — Save a finished or early-ended workout
**Module:** workout (application) · **Owner:** core-dev
- **Given** a workout reaches `finished` (completed or ended), **When** the session publishes the end, **Then** `SaveWorkoutSession` stores the record once (idempotent on retry) and removes the journal.
- **Given** the save fails, **Then** the user keeps the summary, an error is surfaced, and the journal is kept so a retry is possible.

#### S4-09 — Journal and resume after the process was killed (Command log)
**Module:** workout (application, infrastructure) · **Owner:** core-dev
- **Given** a running workout, **When** any command is accepted, **Then** the plan snapshot and the appended command log are persisted before the command returns.
- **Given** a journal exists at app start, **When** `ResumeWorkout` runs at instant t, **Then** `TimerEngine.replay` plus `advanceTo(t)` rebuilds the same state as if the app had never died, including set logs entered so far, and notifications are re-planned.
- **Given** a journal older than the stale limit (Q6), **Then** it is not resumed but offered for saving as ended early.
- **Given** a corrupt journal, **Then** an explicit error is returned, nothing crashes, and the journal can be discarded.

#### S4-10 — Prefill from the last session (`LastSessionPrefill`, Strategy)
**Module:** workout (domain, application) · **Owner:** core-dev
- **Given** a previous session of the same routine (Q7), **When** a set log is prefilled, **Then** `LastSessionPrefill`, appended to the chain, fills fields still empty from the same step's log in that session; the order stays targets, previous set, last session (Q7 may change it).
- **Given** no previous session, **Then** the chain behaves exactly as in Sprint 3, and no existing link was edited.
- **Given** a skipped log in the last session, **Then** it provides no values.

### C. Background notifications (workout, core-dev)

#### S4-11 — Notification planner (pure)
**Module:** workout (domain/application) · **Owner:** core-dev
- **Given** a timeline and engine state at instant t, **When** `planNotifications` runs, **Then** it returns one entry per upcoming phase change (instant, title, body, e.g. "Rest · 60 s", "Go: Squats", "Workout complete"), none in the past, bounded by the window limit (Q8), and none after the end.
- **Given** a rep-based step "until done", **Then** nothing is planned after it (its end is user driven) and the body of the previous entry says so.
- **Given** a paused workout, **Then** the plan is empty.
- Property tests: entries are strictly increasing in time and match the engine's own phase boundaries.

#### S4-12 — Expo notification adapter and permission (Adapter)
**Module:** workout (application port, infrastructure), core · **Owner:** core-dev
- **Given** the `NotificationScheduler` port, **When** `schedule(plan)` and `cancelAll()` run, **Then** the expo-notifications adapter creates a high-importance channel once, schedules exact-instant local notifications with sound and vibration, and cancelling removes all of them (shared contract suite with a fake).
- **Given** the `NotificationPermission` port, **When** `request()` runs (only from the Settings toggle, Q4), **Then** the result is `granted | denied | blocked` as an explicit state, not an exception; `status()` reads it without prompting.

#### S4-13 — Background and return with notifications (extends ADR-006 §9)
**Module:** workout (application) · **Owner:** core-dev
- **Given** a running workout, the **Lock-screen cues** setting on and permission granted, **When** the app goes to background, **Then** the plan is scheduled; **When** the workout is paused or ended while backgrounded-then-returned, **Then** pending notifications are cancelled.
- **Given** the app returns to the foreground, **When** `active` arrives, **Then** all timer notifications are cancelled, the state is rebuilt with `advanceTo(now)`, the ticker restarts, and phases that passed in the background are not replayed as cues.
- **Given** the setting is off or permission is not granted, **Then** nothing is scheduled and the session exposes `backgroundCues: off` for the UI. No permission prompt ever starts from a workout.

#### S4-13b — Lock-screen cues setting
**Module:** settings (domain, application, infrastructure, presentation) · **Owner:** core-dev (store + use cases), ui-dev (section)
- **Given** a fresh install, **Then** `lockScreenCues` is off (stored in the settings table beside the unit preferences, one migration).
- **Given** Settings, **When** the user turns **Lock-screen cues** on, **Then** a one-line explanation precedes the system dialog; granted stores on; denied or blocked keeps it off and shows how to enable it in Android settings.
- **Given** the setting is on but the permission was revoked in Android settings, **When** Settings or a workout opens, **Then** the toggle reads as off with the same hint.

### D. History and quick workout (core-dev)

#### S4-14 — History use cases (module `history`)
**Module:** history (application) · **Owner:** core-dev
- **Given** saved sessions, **When** `ListSessions` runs, **Then** it returns summaries newest first (id, name or "Quick workout", date, duration, set count, ended-early flag), paged.
- **Given** a session id, **When** `GetSession` runs, **Then** it returns the full record, or `history.notFound`.
- **Given** a set log, **When** `UpdateSetLog` runs with valid values (same validation as S3-10), **Then** only that log's editable fields change (Q3); invalid values return `workout.invalidSetLog` listing each field.
- **Given** `DeleteSetLog` / `DeleteSession`, **Then** the log or the session with its logs is removed; deleting the last log leaves the session (Q3).
- **Given** a change, **Then** a `SessionChanged` domain event is published (Sprint 5 stats will subscribe).

#### S4-15 — Quick workout (no routine)
**Module:** workout (domain, application) · **Owner:** core-dev
- **Given** no routine, **When** a quick workout starts (Q2), **Then** a session with no routine exists and the user can add exercises ad hoc from the library, each with the set logs they enter; there is no timer plan, but a total elapsed time runs.
- **Given** the quick workout is finished or ended, **Then** it is saved through S4-08 with the same record shape, and it takes part in the journal and resume (S4-09).

### E. Presentation (ui-dev)

#### S4-16 — History tab and list
**Module:** history (presentation), app · **Owner:** ui-dev
- **Given** saved sessions, **When** the History tab opens (Q5), **Then** a list shows newest first with name, date, duration, set count and an "Ended early" badge; pull to load more.
- **Given** none, **Then** an empty state points to the Workout tab.

#### S4-17 — Session detail with edit and delete
**Module:** history (presentation) · **Owner:** ui-dev
- **Given** a session, **When** opened, **Then** it shows its steps grouped by exercise with each set log, actual work time and rest taken.
- **Given** a set log, **When** the user edits values in the shared inputs (unit preference respected) and saves, **Then** the list shows the new values; invalid input shows the field errors.
- **Given** **Delete** on a log or on the session, **When** confirmed, **Then** it is removed and, for a session, the user returns to the list; the shared leave guard protects unsaved edits.

#### S4-18 — Quick workout screen
**Module:** workout (presentation) · **Owner:** ui-dev
- **Given** the Workout tab, **When** **Quick workout** is tapped, **Then** the user can add an exercise from the library picker, log sets one after another with the S3-19 sheet, see the elapsed time, and **Finish** (saves) or **End** (confirm, saves as ended early, Q1).

#### S4-19 — Resume prompt and background-cue messaging
**Module:** workout (presentation), app · **Owner:** ui-dev
- **Given** a resumable journal at app start, **Then** "Resume workout?" with routine name and elapsed time, **Resume** / **Discard** (confirm).
- **Given** `backgroundCues` is off, **Then** the player shows a short note "Lock-screen cues are off" with a link to the app's Settings screen (Q4).

#### S4-20 — Summary shows a saved session
**Module:** workout (presentation) · **Owner:** ui-dev
- **Given** the workout ended, **When** the summary shows, **Then** it reflects the saved record, set-log edits on the summary use `UpdateSetLog`, and **View in History** opens the detail; a save error shows retry.

### F. Wiring, verification and documentation

#### S4-21 — History and workout DI wiring, thin routes
**Module:** core, app, history, workout · **Owner:** core-dev + ui-dev
- **Given** the composition root, **Then** the repository, scheduler, permission, journal and prefill chain tokens are bound, the History routes are thin, and the lint boundary rules pass.

#### S4-22 — Demo acceptance test (Jest, no E2E)
**Module:** workout, history, test · **Owner:** ui-dev
- **Given** fakes (clock, lifecycle, scheduler, repositories), **When** a routine runs, goes to background and back, ends, and the history is opened, **Then** the flow of demo steps 1, 4, 5, 6 passes in Jest; written first.

#### S4-23 — QA and phone checklist (manual, Expo Go and release APK)
**Module:** tooling (manual) · **Owner:** qa-engineer
- **Given** the demo criteria, **Then** `sprint-4-qa.md` holds AC results and the checklist, including: lock-screen notifications over a 30-minute routine (ADR-002 §7 trial, 20 phase changes, lateness measured), kill and resume, Doze after 10 min locked, permission denied path, history edit/delete, quick workout. Results decide whether Sprint 6's development-build option is needed.

#### S4-24 — ADR-007 as built and ADR-002 trial result
**Module:** docs · **Owner:** architect
- **Given** QA is done, **Then** ADR-007 is set to Accepted with an "as built" section and ADR-002 §7 records the measured timing.

## Work split

- **Phase 1 (architect):** S4-01 (ADR-007, ports, stubs, contract suite names, allowlist for `history`), then S4-05.
- **Phase 2a (core-dev), in order:** S4-02, S4-03, S4-04 (refactors, no behaviour change) before S4-06 to S4-15; then S4-21 (core part).
- **Phase 2b (ui-dev), in parallel after Phase 1:** S4-16 to S4-20 against fakes and the stub ports; files only under `*/presentation` and `src/app`; S4-22 once S4-21 lands.
- **Phase 3 (qa-engineer):** S4-23, then S4-24 (architect).
- core-dev owns `domain`, `application`, `infrastructure`, `core/`, migrations; ui-dev owns `presentation`, `src/app`; no shared files.

## Interfaces

Filled by the architect in Phase 1 (S4-01, 2026-12-23). Why: ADR-007. Exact signatures: the stub files below (types and DI tokens only; the factories are added test-first by the owner into the same file).

**Shared kernel (created):** `shared/domain/ids.ts` (`SessionId`, `parseSessionId`), `shared/domain/notification-permission.ts` (`NotificationPermissionState`), `shared/application/notification-scheduler.ts` (`LocalNotification`, `NotificationScheduler`, `shared.notificationFailed`), `shared/application/notification-permission.ts` (`NotificationPermission`).

**workout (created):** `domain/session-record.ts` (`SessionRecord`, `SessionRoutine`, `SessionDurations`; replaces `WorkoutRecord`), `domain/last-session-logs.ts` (`LastSessionLogs`), `application/ports/session-recorder.ts`, `ports/last-session-lookup.ts` (`LastSessionQuery`), `ports/journal-store.ts` (`Journal`, `JournalHeader`, `JournalEntry`, `workout.journalStorage`, `workout.journalCorrupt`), `application/session/background-cues.ts` (`BackgroundCuesStatus`), `session/session-save-state.ts` (`SessionSaveState`, `workout.sessionSaveFailed`), `application/quick/quick-workout-session.ts` (`QuickWorkoutSession`, `QuickWorkoutSnapshot`, `QuickExerciseEntry`, `workout.unknownQuickExercise`, `workout.quickWorkoutFinished`), `quick/start-quick-workout.ts`, `application/resume/resume-workout.ts` (`FindResumableWorkout`, `ResumeWorkout`, `DiscardWorkout`, `SaveInterruptedWorkout`, `ResumableWorkout`, `ResumedWorkout`, `workout.noJournal`, `workout.journalStale`).

**settings (created):** `domain/lock-screen-cues.ts` (`LockScreenCuesState`), `application/lock-screen-cues-store.ts`, `get-lock-screen-cues.ts`, `set-lock-screen-cues.ts`.

**history (created):** `application/session-repository.ts` (`SessionRepository`, `history.storage`, `history.notFound`), `history-dtos.ts` (`SessionSummary`, `SessionCursor`, `SessionPageRequest`, `SessionPage`, `SessionDetail`, `SessionExerciseGroup`), `session-changes.ts` (`SessionChanged`, `SessionChanges`), use cases `list-sessions.ts`, `get-session.ts`, `update-set-log.ts` (`history.setLogNotEditable`), `delete-set-log.ts`, `delete-session.ts`, `record-session.ts`, `find-last-session-logs.ts`.

**DI tokens** (tested in each layer's `ports.test.ts`): `shared.NotificationScheduler`, `shared.NotificationPermission`; `workout.JournalStore`, `workout.SessionRecorder` (bound to `history.RecordSession`), `workout.LastSessionLookup` (bound to `history.FindLastSessionLogs`), `workout.StartQuickWorkout`, `workout.FindResumableWorkout`, `workout.ResumeWorkout`, `workout.DiscardWorkout`, `workout.SaveInterruptedWorkout`; `settings.LockScreenCuesStore`, `settings.GetLockScreenCues`, `settings.SetLockScreenCues`; `history.SessionRepository`, `history.SessionChanges`, `history.ListSessions`, `history.GetSession`, `history.UpdateSetLog`, `history.DeleteSetLog`, `history.DeleteSession`, `history.RecordSession`, `history.FindLastSessionLogs`.

**Still to add by core-dev (named here, written test-first):** `workout/domain/upcoming-phase-changes.ts`, `workout/application/background/plan-notifications.ts` + `notification-texts.ts`, `RESUME_LIMIT` (12 h) and `NOTIFICATION_WINDOW` (50) in `workout-constants.ts`, `LastSessionPrefill` in `set-log-prefill.ts` (+ `PrefillContext.lastSession`), `buildSessionRecord`, `HISTORY_PAGE_SIZE`; snapshot fields `backgroundCues`, `save`, `record: SessionRecord | null`, notice `lockScreenCuesRanOut`, `WorkoutSession.retrySave()`.

**Contract suites (named; core-dev writes them with the adapter and the fake):** `test/contracts/history/session-repository.contract.ts` (`SqliteSessionRepository`, `InMemorySessionRepository`), `test/contracts/workout/journal-store.contract.ts` (`SqliteJournalStore`, `InMemoryJournalStore`), `test/contracts/notification-scheduler.contract.ts` (`ExpoNotificationScheduler`, `FakeNotificationScheduler`), `test/contracts/notification-permission.contract.ts` (`ExpoNotificationPermission`, `FakeNotificationPermission`), `test/contracts/settings/lock-screen-cues-store.contract.ts` (`SqliteLockScreenCuesStore`, `InMemoryLockScreenCuesStore`). Builder created: `test/builders/session-record.builder.ts` (`aSessionRecord`, `aQuickSessionRecord`, `aSessionSummary`).

**Module edges:** `history → workout, exercises` (new); `workout → settings` now also for `GetLockScreenCues`; `workout → history` forbidden (cycle; DIP ports instead). Public APIs export only what another module, `app/` or `test/support` consumes (S4-05, ADR-007 §8).

### Work split (Phase 2, non-overlapping)

- **core-dev owns:** every `domain`, `application`, `infrastructure` file of workout, history, settings and shared; `src/core/di/**`; `*.schema.ts` and migrations; `test/contracts/**`; port fakes (`test/fakes/in-memory-session-repository.ts`, `in-memory-journal-store.ts`, `in-memory-lock-screen-cues-store.ts`, `fake-notification-scheduler.ts`, `fake-notification-permission.ts`); `test/builders/**` and the existing `test/fakes/fake-workout-session.ts` (snapshot changes); `package.json` (expo-notifications).
- **ui-dev owns:** `src/modules/*/presentation/**`, `app/**` (new: `app/(tabs)/history.tsx`, `app/history/[sessionId].tsx`, `app/workout/quick.tsx`, `app/workout/resume.tsx`), `src/core/presentation/app-tabs.tsx` (History tab), use-case fakes for screen tests (new files `test/fakes/fake-history-use-cases.ts`, `fake-lock-screen-cues.ts`, `fake-quick-workout-session.ts`, `fake-resume-workout.ts`), `test/support/workout-app-harness.tsx`.
- **Shared by section only:** `src/modules/{workout,history,settings}/index.ts` — core-dev edits the domain/application sections, ui-dev the presentation section (append-only).
- **core-dev, in order:** S4-02 (move existing files into `application/session/`, `cues/`, `ports/`; new folders already exist) → S4-03 → S4-04 → **C1:** S4-06 + snapshot fields/`retrySave` + builder/fake updates → S4-07 → S4-14 → S4-08 → S4-09 → S4-10 → S4-13b (core) → S4-11 → S4-12 → S4-13 → **C2:** S4-15 → S4-21 (core).
- **ui-dev, in order:** S4-16 → S4-17 (reuse `SetLogFields` / `useSetLogForm` through the workout presentation exports, generalised to `{ fields, values }`; no copy) → S4-13b section → after C1: S4-20, S4-19 → after C2: S4-18 → after S4-21: S4-22.

## Out of scope

- Stryker runs on `workout/domain` and `exercises/domain` (B3-2, B3-3; need the user's OK), B3-5, B3-7, B3-10 (when touched).
- Statistics, PRs, charts (Sprint 5); settings for cue toggles and default rest (Sprint 6).
- Foreground service or development build (only if the S4-23 timing trial fails, Sprint 6).
- Adding or reordering sets in past sessions; editing times; backup/export of sessions (Sprint 6).

## Definition of Done

See `docs/ENGINEERING_STANDARDS.md` §6. Sprint-specific: item 4 (DRY) means one set-log validation, one prefill chain and one session record shape shared by the summary, history and quick workout; item 6 means the demo criteria above pass in Expo Go on Android and in the release APK, notifications and kill/resume as **(device)** checks.

## Decisions

- 2026-12-23 (user): the workout summary is read-only (save state, Retry, View in History); set corrections happen in the History detail via `UpdateSetLog`. S4-20 AC "summary edits use `UpdateSetLog`" is dropped. Stryker skipped this sprint (B3-2/B3-3 stay in the backlog).

- 2026-12-23 (user): Q1, Q2, Q3 as recommended. Q4 changed: lock-screen cues are an opt-in **Settings** toggle, off by default; the permission is requested only when the user turns it on (S4-13b); content and channel as recommended. Q5–Q10 as recommended (Q8: next 50 phase changes, re-plan on return).

- 2026-12-23 (PO): B3-6, B3-8, B3-9, B3-11 become S4-03, S4-04, S4-02, S4-05; B3-2, B3-3, B3-5, B3-7, B3-10 stay in the backlog.
- 2026-12-23 (PO): No E2E; Jest acceptance test plus the phone checklist.
- 2026-12-23 (core-dev): A log whose exercise is missing from the library entirely (not archived) shows as "Unknown exercise" (archived) and only its RPE is editable; `RecordSession` publishes `recorded` only when the id was not stored yet (a retried save announces once).
- 2026-12-23 (core-dev): routines' stored-value decoders moved to `shared/infrastructure/db/stored-decoding.ts` (third user: history rows, workout journal).
- 2026-12-23 (core-dev): The session journals every set log the book creates (not only `logSet` values), so replay and `SaveInterruptedWorkout` never depend on prefill sources; `upcomingPhaseChanges(state, now, limit)` takes no registry (timing is not per kind); the one-workout slot is a shared `WorkoutSlot` (token `workout.WorkoutSlot`); a journal write failure shows the notice `progressNotSaved`.
- 2026-12-23 (core-dev): Ad-hoc sets: `SetLogOrigin = planned | adHoc` (`kind`), ad-hoc completed logs have `duration: null`; the prefill chain reads an ad-hoc set through `adHocWorkStep` (one step id per exercise); a quick workout loads last-session logs per exercise when it is added.

## Open questions

1. **Q1 — Early-ended workouts.** **Recommended:** saved and marked "Ended early" (as proposed in Sprint 3 Q9); the user can delete them in History. Alternative: ask "Save or discard?" on End.
2. **Q2 — Quick workout shape.** **Recommended:** starts empty; add exercises ad hoc from the library, log sets freely (no timer plan, only elapsed time), finish saves. Alternative: pick a fixed list of exercises first, or reuse a timed ad hoc routine.
3. **Q3 — Editing scope of past sessions.** **Recommended:** edit set-log values (reps, weight, distance, RPE) and delete set logs and sessions; times are read-only and no new sets can be added; deleting the last log keeps the empty session until deleted. Alternative: also add sets.
4. **Q4 — Notification content and permission flow.** **Recommended:** ask once, when the first workout starts, after a one-line explanation; notifications "Rest · 60 s", "Go: Squats", "Workout complete", default sound and vibration on a high-importance channel; denied means foreground only with a note in the player. Alternative: ask at first app launch.
5. **Q5 — History location.** **Recommended:** a new History tab (the list is a primary destination and Sprint 5 stats will sit beside it). Alternative: a list inside the Workout tab.
6. **Q6 — Resume limits.** **Recommended:** prompt "Resume workout?" at app start for journals up to 12 hours old; older ones are offered for saving as ended early. Alternative: always offer resume.
7. **Q7 — Last-session prefill source.** **Recommended:** the same step in the last session of the same routine; if none, the last log of the same exercise and set number in any session; chain order stays targets, previous set in this workout, last session. Alternative: last session wins over the targets.
8. **Q8 — Notification window.** **Recommended:** schedule the next 50 phase changes when backgrounding and re-plan on return (ADR-002 risk table); longer routines run out silently and the player says so after return.
9. **Q9 — Timing trial.** **Recommended:** run the ADR-002 §7 trial (20 phase changes, 30 min, screen off) in S4-23 before accepting the Expo Go approach; failure moves the development-build decision to the user.
10. **Q10 — Session retention.** **Recommended:** keep sessions forever (no auto-delete); deletion is manual only.
