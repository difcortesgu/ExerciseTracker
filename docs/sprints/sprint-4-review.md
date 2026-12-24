# Sprint 4 — Design review (architect, 2026-12-23)

Scope: `git diff 995402b..HEAD` — `workout/application` (session, quick, resume, background), `workout/infrastructure`
(journal), `history/**`, settings lock-screen cues, `shared/{application,infrastructure}` notifications,
`core/di/*-registrations.ts`. Checked against `docs/ENGINEERING_STANDARDS.md` and ADR-007 (now "as built", §10).

**Verdict:** layering, consumer-owned ports (`SessionRecorder`, `LastSessionLookup`), the Observer, the never-throwing
adapters and the shared contract suites are sound; no lint, cast or skipped-test violations in production code. No
must-fix for the sprint close, but **R1 and R2 can lose or duplicate a workout and should be fixed before the Sprint 4
build is pushed** (the journal format is unreleased, so it can still change without a version bump). Everything else is
backlog (B4-1 to B4-9).

## Findings (ranked)

**R1 (high, before push) — A session id is minted per save, so a journal that outlives its save is saved twice.**
`save-interrupted-workout.ts:70,88`, `create-workout-session.ts:135`, `create-quick-workout-session.ts:141` call
`newSessionId(idGenerator.next())` when the record is built; `save-interrupted-workout.ts:125` ignores the
`journal.clear()` result and the sessions only show a notice (`create-workout-session.ts:83`). If the clear fails after
a successful save, the next app start offers the same workout again and saving it creates a second history entry: the
recorder's idempotency by id cannot help because the id is new.
Fix (core-dev, TDD): create the `SessionId` at `begin` and store it in the journal header (timed and quick); records
built from a live or replayed journal reuse it. Red first: a `SaveInterruptedWorkout` test with a journal store whose
`clear` fails, run twice, expects one stored session; a codec round-trip property with the id.

**R2 (high, before push) — Starting a workout silently overwrites an unfinished journal.**
`sqlite-journal-store.ts:38-40` (`begin` deletes the old rows), `start-workout.ts:46`, `start-quick-workout.ts:30`.
The only guard is the `ResumePrompt` dialog on the Workout tab (`workout-screen.tsx:138`), which appears only after
`FindResumableWorkout` resolves; a routine tapped before that (or a future start path elsewhere) discards the
interrupted workout. The rule "never drop an unfinished workout implicitly" belongs in the application layer.
Fix (core-dev, ui-dev for the message): inside the slot, `StartWorkout` / `StartQuickWorkout` load the journal and
return `workout.unfinishedWorkout` when one exists; the Workout tab then shows the prompt. Red first in
`start-workout.test.ts` / `start-quick-workout.test.ts`.

**R3 (medium) — Set-log decoding is copied between two modules, and both files are over the size limit.**
`journal-codec.ts:183-193, 354-430` and `session-row-mapper.ts:211-272` decode round positions, set-log origins and
weight/distance values twice, in two styles (early returns vs `andThen` chains); standards §5 forbids copy-paste
between modules. `journal-codec.ts` is 483 lines, `session-row-mapper.ts` 309.
Fix (core-dev): move the generic decoders (instant, duration, weight, distance, nullable, number list) into
`shared/infrastructure/db/stored-decoding.ts`; give workout one domain smart constructor for set-log origins and values
(exported through `@modules/workout`, 100 % domain coverage) that both mappers call; split `journal-codec.ts` into a
timeline/header codec and an entry codec.

**R4 (medium) — Post-finish edits are a dead and lossy path after the read-only summary decision.**
`workout-session.ts:44-45` still documents "`logSet` still works (editing on the summary)";
`create-workout-session.ts:206-211` and `create-quick-workout-session.ts:217` change `record` after `saver.save` has
run (later saves are ignored, `session-saver.ts:56`) and append to a journal that is already cleared. Nothing in the UI
calls it now, but any future caller loses the edit silently; `create-quick-workout-session.test.ts:150` pins the old
behaviour.
Fix (core-dev, TDD): after finish, `logSet` / `editSet` return a `workout.finished` error; delete `withSetLogs`
(`session-snapshot.ts:127`); rewrite the test as "refuses set changes once finished".

**R5 (medium, trial risk) — 50 notifications are scheduled one native call at a time while the app is backgrounding.**
`expo-notification-scheduler.ts:42` awaits each `scheduleNotificationAsync` in a loop. If Android suspends JS before
the loop ends, only part of the plan exists and no notice tells the user.
Fix: QA's S4-23 trial also checks that the last notification of a long routine arrives (count delivered vs planned);
core-dev schedules with `Promise.all` (order does not matter, triggers are absolute) and adds an adapter test.

**R6 (low) — A quick workout swallows journal write failures.**
`create-quick-workout-session.ts:91` passes `() => undefined` as `onFailure`; ADR-007 §3 says the failure is surfaced as
a notice (the timed session shows `progressNotSaved`).
Fix (core-dev + ui-dev): `notices` on `QuickWorkoutSnapshot`, shown by the quick player like the timed one.

**R7 (low) — Small duplications and rules outside the domain.**
- `SetLogRules` is built three times (`create-workout-session.ts:48`, `replay-timed-journal.ts:52`,
  `save-interrupted-workout.ts:58`), and `save-interrupted-workout.ts:64` re-implements `recordAll`
  (`session-support.ts:13`) with `fresh = false`. Fix: one `setLogRulesOf(...)` and reuse `recordAll`.
- The "effectively on" reading is in `background-cues.ts` (`readBackgroundCues`) and again in
  `session-lock-screen-cues.ts:194`. Fix: the latter calls `readBackgroundCues`.
- `set-lock-screen-cues.ts:28` (`on && permission === 'granted'`) is the stored-choice rule, next to its twin in
  `settings/domain/lock-screen-cues.ts`. Fix: `chosenLockScreenCues(on, permission)` in the domain.
- The next ad-hoc position (`create-quick-workout-session.ts:194-195`) and the whole-second truncation
  (`:63-67`, the third `MILLISECONDS_PER_SECOND`) are pure rules. Fix: `nextAdHocPosition` in
  `workout/domain/set-log.ts`, `truncateToWholeSeconds` in `shared/domain/duration.ts`.
Owner: core-dev.

**R8 (low) — Files over 250 lines.** Tests: `player-screen.test.tsx` 429 (was 384, B3-10 grew),
`resume-workout.test.ts` 319, `session-detail-screen.test.tsx` 301, `journal-codec.test.ts` 277,
`set-log-prefill.test.ts` 273, `session-repository.contract.ts` 271, `create-quick-workout-session.test.ts` 257.
Production: `set-log.ts` 253 (plus R3's two). Fix: split by `describe` group when next touched; owners ui-dev
(screens) and core-dev (rest). Folds B3-10 in.

**R9 (low) — Naming and housekeeping.**
- `session-snapshot.ts:107`: the `recordOf` TSDoc sits above `newSessionId`; and `newSessionId` is imported by quick and
  resume from a snapshot file. Move it to `session/session-id.ts` (or drop it with R1).
- `history-registrations.ts`: the `writes` helper is also used by the read use cases `ListSessions` and
  `FindLastSessionLogs`; name it for what it holds (`withChanges`) or give reads their exact dependencies.
- `quick-workout-support.test.tsx:140`: `latest as QuickWorkoutView`; replace with a narrowing assertion.
- `get-session.ts` `groupsOf` (consecutive-exercise grouping) is a pure rule; move to `history/domain` when the stats
  sprint reuses it.
Owner: core-dev (ui-dev for the test cast).

## Not findings

- `workout/application` now 170-250-line files at most, grouped as S4-02 asked; `workout/index.ts` follows ADR-007 §8.
- `history → workout/exercises/settings` edges match ADR-007 §2 and the boundary allowlist.
- Two copies of "start or resume a timed session" (`start-workout.ts`, `resume-use-cases.ts:126-149`) are below the
  rule of three; extract when a third entry point appears.
