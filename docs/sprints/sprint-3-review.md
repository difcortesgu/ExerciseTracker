# Sprint 3 — Design review (architect, 2026-12-23)

Scope: `src/modules/workout/**`, `src/core/di/workout-registrations.ts`, `src/shared/ui/use-leave-confirmation.ts`,
`src/shared/{application,infrastructure}` app-lifecycle, `tooling/sounds`, coverage policy. ADR-006 is Accepted with
as-built deviations D1–D7 (§11).

**Verdict:** layering, ports and patterns are sound; one must-fix (M1), seven backlog items, the rest fine as is.

## Must fix now

**M1 — A new session can lose its beeps and keep-awake to the previous session's late disposal.**
**Fixed 2026-12-23 (core-dev):** `onDispose(settled)` + `StartWorkout` awaits `previousDisposal` before `prepareCueOutputs`; `start-workout.test.ts` asserts `prepare, release, prepare` / `activate, release, activate` with `release` held (red before the fix).
`create-workout-session.ts:165-180`, `start-workout.ts:52,62`, `expo-audio-cue-player.ts:40,56`,
`expo-screen-keep-awake.ts:31`.
The cue adapters are container singletons; `dispose()` frees the slot at once (`:179`) but publishes
`SessionDisposed` (keep-awake off, voice stop) and `audioCuePlayer.release()` later on the old delivery chain
(`:171-178`). A start that follows quickly (the remount path `start-workout.ts` explicitly supports, or Fast Refresh)
runs `prepare()`; it sees the old players (`expo-audio-cue-player.ts:40`) and keeps them, then the old `release()`
removes them: the whole workout plays no beeps and shows no notice. Likewise the old `deactivateKeepAwake` on the
shared tag can land after the new `activate`, and the old `stop` can cut the new "Get ready".
Fix (core-dev, TDD):
1. `WorkoutSessionInput.onDispose: (settled: Promise<void>) => void`; in `dispose()` call it after the release is
   chained, passing `delivery`; add a `.catch` that logs to the release chain (`:172-178` has none, unlike `publish`).
2. `createStartWorkout`: keep `let previousDisposal: Promise<void> = Promise.resolve()`; `onDispose` stores the
   promise and frees the slot synchronously (the StrictMode test stays green); `attempt` awaits `previousDisposal`
   before `prepareCueOutputs`.
3. Red first: give `CueCallRecorder` (`test/fakes/cue-call-recorder.ts`) a `hold(method)` that returns a resume
   function; in `start-workout.test.ts` start, dispose with `release` held, start again and assert the audio calls are
   `prepare, release, prepare` and keep-awake `activate, release, activate`; in `create-workout-session.test.ts`
   assert the promise given to `onDispose` settles only after `release`.

## Backlog (added to `BACKLOG.md` as B3-5 … B3-11)

- **B3-5 (a) Leave guard: `ask()` and `leaveAfterConfirm` are not tied.** `use-leave-confirmation.ts:50` stores a
  no-op leave; with the default `leaveAfterConfirm: true` (`:40`) `confirm` calls `leaveWith(no-op)` (`:57`), which
  turns the guard off for good while the screen stays. Not reachable today (the only `ask` caller,
  `player-screen.tsx:103`, passes `false`), but the API is unsafe. Fix: overloads so `ask` exists only on the result
  of `useLeaveConfirmation({ …, leaveAfterConfirm: false })`, or store the pending leave as
  `{ source: 'navigation', repeat } | { source: 'ask' }` and never call `leaveWith` for `ask`. Add the missing test
  for `ask` + default.
- **B3-6 (c) Set-log book is domain logic in application.** `session-set-logs.ts:49-183` (one log per step, latest
  wins; `restTaken` from the following rest `:94-104`; sheet rules `:121-137`) is pure and belongs in
  `workout/domain/set-log-book.ts` under the 100 % domain threshold and property tests. Its only application ties are
  `isStaleEvent`/`DeliveryContext` (`:20-24`, replace by a per-event `fresh: boolean` from the session) and
  `unknownSetLog` (move to a domain error).
- **B3-7 (b) Player wording by kind.** `player-texts.ts:37` and `:98` are exhaustive `switch`es (a new kind fails to
  compile) and only format, so QA's call that T3 allows them is **confirmed**. But `:88`, `:115-116` and `:204` test
  the kind non-exhaustively: a new kind would silently show as "work" without targets. Fold all five into one
  `{ [K in StepKind]: … }` table as `cue-texts.ts:38` does, before AMRAP or any new kind.
- **B3-8 DRY: the "played step" predicate is written four times.** `session-snapshot.ts:41-42`, `position.ts:34`,
  `step-readings.ts:41`, `step-moves.ts:134`. Add `isPlayedStep(registry)` and `nextPlayedStep` to
  `domain/position.ts`; `session-snapshot.ts:36-44` uses them.
- **B3-9 (c) Application folder cohesion.** `workout/application` has 22 source files (largest 187 lines, each single
  purpose, no god object) in one flat folder. Before Sprint 4 adds persistence, group into `session/` (session,
  factory, snapshot, record, events), `cues/` (subscribers, decorators, stale rule, texts, prepare) and `ports/`.
- **B3-10 (e) Test files above 250 lines created this sprint.** `player-screen.test.tsx` (384): split along its four
  `describe` groups (`:99`, `:184`, `:235`, `:309`). `timer-engine-commands.test.ts` (274) and
  `create-workout-session.test.ts` (266): split when next changed (B2-2 rule). No B2-2 file was touched.
- **B3-11 Public API wider than its consumers.** `workout/index.ts:17-143` exports about 50 symbols; outside the module
  only `WorkoutScreen` and `WorkoutPlayerScreen` are imported (`app/`, `test/support/workout-app-harness.tsx`; the
  composition root imports deep paths like every module). Trim to what Sprint 4/5 consumers need when they arrive.

## Fine as is

- **Layers and boundaries:** domain has no React/Expo/application imports; Expo sits behind four adapters
  (`workout/infrastructure/expo-*`), timers behind `interval-ticker.ts`, RN `AppState` behind its adapter; every port has a contract
  suite run by fake and adapter (`test/contracts/workout/*`, `app-lifecycle.contract.ts`). Presentation reaches the
  session only through `WorkoutSession` / `WorkoutSnapshot`; no time math in `use-workout-player.ts`.
- **Patterns:** State `phase-states.ts` (no phase × command `switch`); Strategy + Registry `step-kind.ts` (engine,
  position, progress kind-agnostic); Command log + `replay` (property-tested); Observer bus
  `create-workout-event-bus.ts:14-23` (sequential, order-preserving); Decorators in the decided order
  (`workout-registrations.ts:77-78`, error isolation outermost); Chain `set-log-prefill.ts` bound to
  `PrefillChainToken`. The `switch (event.type)` in each cue subscriber is the subscriber's event filter, not sprawl.
- **(d) `tooling/sounds/cue-sounds.js` and the WAVs:** deterministic, tested on header, fade, pitch, determinism and
  byte-equality of the committed files; 100 % threshold consistent with `tooling/release` and `tooling/exercise-db`;
  own licence (`assets/sounds/README.md`). The coverage-policy change only adds a glob (thresholds only go up). The
  ADR-001 coverage table was missing the exercise-db and sounds rows; added.
- **`AppLifecycle`:** port promises "never with the state it already had" and the adapter enforces it
  (`react-native-app-lifecycle.ts`), so `create-workout-session.ts:124-135` never starts a second ticker.
- **Test quality:** behaviour-named tests over fakes (no internal mocks), fast-check properties for the engine and set
  logs, contract suites for every port. The one gap is the missing `ask` + default test (B3-5).
