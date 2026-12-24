# ADR-007: Sessions, history, journal and background notifications

- **Status:** Proposed, built (S4-24, 2026-12-23; "As built" in §10). Becomes **Accepted** only once
  the S4-23 phone checklist passes the ADR-002 §7 timing trial (**pending trial**, not yet run);
  if the trial fails, trigger 1 of ADR-002 §7 applies and a development-build ADR follows.
- **Date:** 2026-12-23
- **Deciders:** architect; user decisions Q1–Q10 of 2026-12-23 (`docs/sprints/sprint-4.md`;
  Q4 changed: opt-in Settings toggle "Lock-screen cues", off by default)
- **Implements:** ADR-002 §5–7 (background notifications, rebuild, persistence), ADR-006 §2
  (command log), §7 (prefill chain extension point), §9 (lifecycle).

## Context

Sprint 4 saves every workout (finished or ended early) with its set logs and measured times,
survives Android killing the app mid-workout, lets the user browse and correct the history, adds a
free-form quick workout and prefills from the last session. While the phone is locked, scheduled
local notifications are the only cue Expo Go allows (ADR-002 §6). The exact signatures are in the
stub files listed in `docs/sprints/sprint-4.md` "Interfaces"; this ADR records why.

## Decisions

### 1. One session record, two history tables

- **`SessionRecord`** (`workout/domain/session-record.ts`): `id: SessionId`, `routine:
  { id, name } | null` (snapshot; `null` = quick workout), `startedAt`, `endedAt`, `endReason`
  (`completed` | `ended` = "Ended early", Q1), `durations { total, active, work | null,
  rest | null }` and `setLogs: SetLog[]`. One shape for the summary, the history and quick
  workouts (DoD 4). It **replaces** Sprint 3's in-memory `WorkoutRecord`; the snapshot's `record`
  becomes `SessionRecord | null` (S4-06, S4-20). Named `SessionRecord` because `WorkoutSession`
  already is the active application object (ADR-006 §3). The command log is not part of the
  record (the journal holds it while the workout runs; YAGNI afterwards).
- **`SessionId`** joins `ExerciseId` / `RoutineId` in `shared/domain/ids.ts`: it crosses workout,
  history and (Sprint 5) stats, and module domains may not import each other.
- **Set logs stay PLAN §3 / ADR-006 §7 values.** `origin.stepIndex` is a log's key inside its
  session (one log per timeline step; for a quick workout the order of logging), so history edits
  and deletes need no new id. **Quick workouts (S4-15):** `SetLogOrigin` becomes a discriminated
  union (`planned`, today's fields; `adHoc`, `stepIndex` + `setNumber` only), and an ad-hoc
  completed log has `duration: null`, `restTaken: null` (no timer, Q2). Core-dev shapes the exact
  type test-first; the record and DTOs reference `SetLog` and do not change.
- **Tables (history module, `history/infrastructure/history.schema.ts`), one drizzle-kit
  migration (S4-07):**
  - `sessions`: `id` PK, `routine_id` NULL, `routine_name` NULL, `started_at`, `ended_at` (epoch
    ms), `end_reason`, `total_ms`, `active_ms`, `work_ms` NULL, `rest_ms` NULL. Indexes
    `(started_at, id)` for the newest-first keyset list and `(routine_id, started_at)` for prefill.
  - `session_set_logs`: PK `(session_id, step_index)`, `status`, `exercise_id`, `origin_kind`,
    `exercise_step_id` NULL, `block_path` / `rounds` (JSON text), `set_number`, `reps`,
    `weight_kg`, `distance_m`, `rpe`, `duration_ms`, `rest_taken_ms` (NULL when absent),
    `completed_at`. Index `(exercise_id, completed_at)` for the per-exercise prefill fallback.
  - Columns, not one JSON blob, so Sprint 5 stats can aggregate in SQL. Canonical units only.
  - SQLite foreign keys are not enabled in this app (no `PRAGMA foreign_keys`), so deleting a
    session deletes its logs **explicitly in the same transaction**; no reliance on `CASCADE`.
  - Save is idempotent by `id` (`INSERT … ON CONFLICT DO NOTHING` in one transaction), so a retry
    after an unclear failure never duplicates (S4-08).
- **Settings:** `lockScreenCues` is a new key in the existing key-value `settings` table
  (ADR-005 §T5), so it needs **no migration** (S4-13b's "one migration" is not needed).
- Never edit a shipped migration; the S4-07 test runs the migration on a Sprint 1-3 database.

### 2. A `history` module; workout owns its ports (Dependency Inversion)

- **New edges:** `history → workout` (record and set-log types, `validateSetLogValues` /
  `loggedFieldsOf` reused by `UpdateSetLog`: one validation, DoD 4) and `history → exercises`
  (names and tracked metrics through `GetExerciseReferences`), and `history → settings` (unit
  preferences in the session detail; added 2026-12-23 during Phase 2). `workout → history` is **not**
  allowed (cycle).
- Workout still has to save sessions and read the last one. It declares two consumer-side ports
  in `workout/application/ports/`: `SessionRecorder` and `LastSessionLookup` (function types,
  like `GetWorkoutPlan`). History implements them with its use cases `RecordSession` and
  `FindLastSessionLogs`; the composition root binds `SessionRecorderToken` →
  `RecordSessionToken` and `LastSessionLookupToken` → `FindLastSessionLogsToken`, so `tsc` checks
  the assignability. The ports' error type is the base `DomainError`: workout reacts to every
  failure the same way (keep the journal, show retry; start without last-session prefill) and
  wraps it as `workout.sessionSaveFailed` with the cause code; the concrete codes
  (`history.storage`, `history.notFound`) stay history's.
- **Rejected:** history inside `workout` (the module is already the largest; history is a primary
  tab with Sprint 5 stats beside it, Q5); the record type in history with `workout → history`
  (history needs workout's set-log validation, so the edge would point both ways); a shared-kernel
  record (feature logic in the kernel).
- **`SessionChanges`** (`history/application/session-changes.ts`) is an **Observer** subject of
  `SessionChanged { sessionId, change }`, published by the history use cases after each
  successful write (including `RecordSession`, so a session saved by workout is announced too).
  Its Sprint 4 consumer is the History list (refresh when a workout is saved while the tab is
  mounted); Sprint 5 stats subscribes through `@modules/history`. It replaces nothing in
  ADR-006 §5 (that bus is per workout and carries timer events).
- History is CRUD over a **Repository** (`SessionRepository`, `history.SessionRepository`):
  `save`, `get`, `list` (newest first, keyset cursor `(startedAt, id)`), `replaceSetLog`,
  `deleteSetLog`, `delete`, `latestOfRoutine`, `latestLogsOf`. Use cases: `ListSessions`,
  `GetSession` (returns `SessionDetail` with logs grouped by consecutive exercise, names and
  editable fields, so the screen only formats), `UpdateSetLog` (completed logs only; values only,
  times read-only, Q3), `DeleteSetLog` (the last log leaves the session, Q3), `DeleteSession`,
  `RecordSession`, `FindLastSessionLogs`. Sessions are kept forever (Q10).

### 3. Journal and resume after a kill (Command log)

- **Port `JournalStore`** (`workout/application/ports/journal-store.ts`), owned by workout, tables
  `workout_journal` (one row: header JSON with `kind`, the `sessionId` created at `begin` and
  reused by every record built from the journal (B4-1), routine snapshot, timeline, `startedAt`,
  plus a format `version`) and `workout_journal_entries` (`seq` autoincrement, `type`, payload
  JSON). One migration in S4-09.
- **Synchronous** (`begin`, `append`, `load`, `clear` return `Result`, not promises): `dispatch` and
  `logSet` are synchronous and the entry must be durable, in order, before they return (S4-09);
  the app's drizzle database is already the `'sync'` expo-sqlite flavour, and an entry is one
  small insert. An async port would need a write queue to keep the order. Accepted cost: a few
  hundred microseconds on the JS thread per command.
- **Entries:** accepted player commands (`RecordedCommand`), set-log writes (latest per step wins
  on replay; the log values are not engine commands), and for quick workouts `exerciseAdded` and
  `quickFinished`. Replaying = `TimerEngine.replay(timeline, commands)` + `advanceTo(now)` + the
  set-log book over the logs: by ADR-006 §1 this equals the state as if the app never died.
- **Life of a journal:** `begin` when a workout or quick workout starts; `append` per accepted
  entry; `clear` after the session was saved (S4-08) or discarded. A failed save keeps it, so a
  retry (or the next app start) can still save. A journal write failure is logged and surfaced as
  a notice; the workout continues (the timer must never stop for persistence).
- **Resume (Q6):** `FindResumableWorkout` at app start (the Workout tab, S4-19) reports kind,
  routine name, start, elapsed and `stale` (older than `RESUME_LIMIT` = 12 h, a named constant in
  `workout-constants.ts`). Fresh: **Resume** (`ResumeWorkout` → the player or the quick workout
  screen) or **Discard** (`DiscardWorkout`). Stale: **Save as ended early**
  (`SaveInterruptedWorkout`, ended at the last journaled instant) or Discard. A corrupt journal
  (decode failure, unknown `version`) is `workout.journalCorrupt`: nothing crashes, only Discard
  is offered. `ResumeWorkout` takes the same one-workout slot as `StartWorkout` (A2).
- The codec (JSON ↔ domain values, branded `Instant` / `Duration` re-validated) is
  infrastructure, tested with round-trip properties.

### 4. Last-session prefill (Chain of Responsibility extension)

- `PrefillContext` gains `lastSession: LastSessionLogs` (`workout/domain/last-session-logs.ts`;
  `sameRoutine` logs of the newest session of the routine, `sameExercise` newest logs per
  exercise, Q7). `StartWorkout` / `StartQuickWorkout` / `ResumeWorkout` load it once through
  `LastSessionLookup` before the session starts (a failure is logged and means "no last session").
- `LastSessionPrefill` (`set-log-prefill.ts`) is a **stateless** strategy appended to the chain
  bound to `PrefillChainToken`: targets → previous set → last session (Q7). It fills only fields
  still empty: first the same step (exercise step id, rounds, set number) in `sameRoutine`, then
  the same exercise and set number in `sameExercise`; skipped logs give nothing; RPE never. No
  existing link changes (Open/Closed). Rejected: a per-workout chain built with the data inside
  the strategy (the chain would stop being a composition-root constant).

### 5. Background notifications

- **Planner (pure):** `upcomingPhaseChanges(state, registry, now, limit)` in
  `workout/domain/upcoming-phase-changes.ts` walks the timeline from the engine state with the
  engine's own end rule (`run.startedAt + duration + pausedFor`): one change per step start and
  one for "finished", strictly increasing, none at or before `now`, stopping after an open-ended
  (rep-based) step's start, at the end, or at `limit`; empty when not running (paused, idle,
  finished). `planNotifications` (`workout/application/background/plan-notifications.ts`) maps
  each change to `LocalNotification { at, title, body }` with a kind-keyed text table
  (`notification-texts.ts`, like `cue-texts.ts`): "Rest · 60 s", "Go: Squats", "Workout
  complete"; the last entry before a rep-based step says "… then tap Done when finished".
  `NOTIFICATION_WINDOW` = 50 (Q8) in `workout-constants.ts`.
- **Ports in the shared kernel** (`shared/application/notification-scheduler.ts`,
  `notification-permission.ts`): `NotificationScheduler { schedule(list), cancelAll() }` and
  `NotificationPermission { status(), request() }` → `granted | denied | blocked`
  (`shared/domain/notification-permission.ts`), never an exception. Shared, not workout-owned,
  because settings requests the permission and both expo-notifications adapters must share one
  channel (Android 13+ shows the permission dialog only once a channel exists). The scheduler is
  generic (no workout words). Adapters in `shared/infrastructure/notifications/` with one
  `ensureChannel` (id `workout-cues`, high importance, default sound, vibration), date triggers at
  exact instants; `cancelAll` cancels pending and dismisses delivered notifications (the app has
  no others).
- **Package:** `expo-notifications` (`npx expo install`, SDK 58), installed by core-dev in S4-12.
  **Expo Go:** local notifications work on Android; only remote push was removed from Expo Go
  (SDK 53+). No development build needed. To verify in S4-12/S4-23: the import-time warning about
  push in Expo Go is harmless, and the release APK manifest contains `POST_NOTIFICATIONS` (else
  `android.permissions` in `app.json`). Delivery timing is the ADR-002 §7 trial (S4-23).
- **Setting (Q4):** `lockScreenCues` in the settings module: `LockScreenCuesStore` port (key in
  the settings table), `GetLockScreenCues` (effective state: stored on **and** `granted`, never
  prompts) and `SetLockScreenCues` (turning on is the only `request()` call in the app; granted
  stores on, denied/blocked stores off and returns the state for the hint). The rule lives in
  `settings/domain/lock-screen-cues.ts`.
- **How workout reads it:** through the public `GetLockScreenCues` use case of `@modules/settings`
  (the `workout → settings` edge already exists for units), injected into the session factory by
  the composition root: a published use case *is* the contract, so a workout-side wrapper port
  with one implementation was rejected (YAGNI). An `err` reads as off. Workout imports no
  settings internals and never touches `NotificationPermission`.

### 6. Lifecycle (extends ADR-006 §9)

- **Start / resume / foreground return:** read `GetLockScreenCues` → snapshot
  `backgroundCues: 'on' | 'off'` (the player's "Lock-screen cues are off" note links to Settings).
- **Background:** stop the ticker, publish `SessionBackgrounded` (as today), then, if
  `backgroundCues` is on and the phase is running: `cancelAll()` then
  `schedule(planNotifications(now))`. Scheduling failures are logged, the workout continues.
- **Active:** `cancelAll()` first, re-read the setting, `advanceTo(now)` (catch-up cues are stale
  and dropped, ADR-006 §5), `SessionForegrounded`, restart the ticker. If the plan window was
  exhausted before `now`, add the notice `lockScreenCuesRanOut` (Q8).
- **Pause, end, finish, dispose, discard:** `cancelAll()`. JS does not run in the background, so a
  pause can only happen in the foreground, where nothing is scheduled.
- **App start without a journal:** `cancelAll()` (leftovers after a crash). Notifications
  scheduled before a kill keep firing on time (the timeline keeps running), which is correct;
  they are cancelled and re-planned by the resumed session.

### 7. Quick workout

`StartQuickWorkout` creates a `QuickWorkoutSession` (`workout/application/quick/`): observable
like `WorkoutSession`, no engine; `addExercise(exercise)` takes the picked exercise's id, name
and tracked metrics (stored in the journal, so resume needs no lookup); `logSet` /
`editSet` use the S3-10 validation and the same prefill chain; `finish('completed' | 'ended')`
builds the same `SessionRecord` (`work`/`rest` `null`) and saves through `SessionRecorder`
(S4-08). Elapsed time comes from `clock.now()` on the display ticker. Routes:
`app/workout/quick.tsx`, and `app/workout/resume.tsx` for both resumed kinds (static segments win
over `[routineId]` in expo-router).

### 8. Public API policy (S4-05)

`index.ts` exports **only what another module, `app/` or `test/support` consumes**; the
composition root and tests import the files they wire directly (as they already do). Exports are
added with their first outside consumer and removed with the last. `workout/index.ts` shrank from
~60 symbols to the screens plus what history needs.

### 9. Patterns

| Pattern | Where | Problem it solves here |
|---|---|---|
| **Repository** | `SessionRepository`, `JournalStore` | storage behind ports, in-memory fakes and SQLite adapters pass one contract suite |
| **Dependency Inversion** (ports owned by the consumer) | `SessionRecorder`, `LastSessionLookup` | workout saves and reads sessions without depending on history (no cycle) |
| **Command log / Event sourcing (light)** | journal entries + `TimerEngine.replay` | resume after a kill = replay; no derived state saved |
| **Chain of Responsibility** | `LastSessionPrefill` appended | new prefill source without editing the others |
| **Observer** | `SessionChanges` | history screens now, stats in Sprint 5, without history knowing them |
| **Adapter** | expo-notifications scheduler / permission, SQLite stores | Expo and SQLite behind ports; a foreground-service adapter can replace the scheduler (ADR-002 §7) |
| **Strategy table** | `notification-texts.ts` | one text per step kind, no `switch` |
| **Factory** | `buildSessionRecord`, `createQuickWorkoutSession`, `createSessionChanges` | immutable records and per-workout objects |

### 10. As built (S4-24, 2026-12-23)

Implemented as decided above, with these deviations (user, PO and core-dev decisions in
`docs/sprints/sprint-4.md` → Decisions; design review in `docs/sprints/sprint-4-review.md`):

- **D1 — Read-only summary (user).** The workout summary shows the save state, Retry and "View in
  History"; set corrections happen only in the History detail through `UpdateSetLog`. The S4-20
  criterion "summary edits use `UpdateSetLog`" was dropped. The sessions still accept `logSet` /
  `editSet` after finish; review R4 / B4-4 makes them refuse.
- **D2 — Every created set log is journaled** (not only `logSet` values), so replay and
  `SaveInterruptedWorkout` never depend on prefill sources (they replay with an empty
  `LastSessionLogs`).
- **D3 — `upcomingPhaseChanges(state, now, limit)` takes no registry** (timing is not per step kind);
  `planNotifications` still uses the registry for the texts.
- **D4 — One-workout slot is a shared `WorkoutSlot`** (`workout/application/workout-slot.ts`, token
  `workout.WorkoutSlot`) taken by `StartWorkout`, `StartQuickWorkout` and `ResumeWorkout`; it carries
  the previous session's disposal promise (Sprint 3 M1).
- **D5 — Journal failures.** A timed session shows the notice `progressNotSaved`; the quick workout
  only logs it (review R6 / B4-6).
- **D6 — Ad-hoc sets.** `SetLogOrigin = planned | adHoc` (`kind`); ad-hoc completed logs have
  `duration: null` and `restTaken: null`; the prefill chain reads an ad-hoc set through
  `adHocWorkStep` (one step id per exercise); a quick workout loads the last-session logs of an
  exercise when it is added (not once at start).
- **D7 — History details.** A log whose exercise is missing from the library shows as "Unknown
  exercise" (treated as archived, only RPE editable); `RecordSession` publishes `recorded` only when
  the id was not stored yet, so a retried save announces once. The `history → settings` edge (units)
  was added during Phase 2 (§2).
- **D8 — Shared stored-value decoders** moved from routines to
  `shared/infrastructure/db/stored-decoding.ts` (third user: history rows and the journal).
  Set-log decoding itself is still duplicated between the journal codec and the history row mapper
  (review R3 / B4-3).
- **D9 — Stryker** was skipped this sprint by the user (B3-2 / B3-3 stay open).
- **Known gaps before the push** (review R1 / R2, B4-1 / B4-2): the session id is minted when the
  record is built, not at `begin`, so a journal whose clear failed after a save can be saved twice;
  `JournalStore.begin` replaces an unfinished journal, and only the Workout tab's resume prompt
  guards against that.
- **Pending trial:** notification lateness, Doze and the scheduling of the full 50-change window
  (review R5) are checked by the S4-23 phone run; no result is recorded yet.

## Consequences

- One record shape, one set-log validation, one prefill chain shared by the summary, history
  and quick workouts.
- A killed workout costs nothing but the time to replay; a journal write is synchronous.
- Lock-screen cues depend on Android delivering notifications on time; the S4-23 trial decides
  (ADR-002 §7). They are opt-in, so the default experience never prompts.
- `workout` gains ports but no new module edge; `history` depends on `workout`, `exercises` and `settings`.
- Open (pending trial, S4-23): exact notification lateness; whether Doze defers them on the
  user's phone; whether the whole window is scheduled before Android suspends JS.
