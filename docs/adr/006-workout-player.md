# ADR-006: Workout player

- **Status:** Accepted (architect, Sprint 3 design review, 2026-12-23). Proposed in Phase 1 on
  2026-12-05. As-built deviations from T1–T9 are in §11; the S3-24 phone checklist is still open
  and may amend §6 (audio mode, voice latency).
- **Date:** 2026-12-05
- **Deciders:** architect; user decisions Q1–Q13 = (a) of 2026-12-05 (`docs/sprints/sprint-3.md`)
- **Implements:** ADR-002 §1–4 (timestamp engine, State, Command, Observer) for the foreground;
  ADR-005 §1–2 (the workout maps the routines step list 1:1). Sprint 4 adds ADR-002 §5.

## Context

Sprint 3 turns the Workout tab into a player for Ready routines: lead-in countdown, timed and
rep-based steps, pause / resume / skip / back / done / end, beeps, voice, vibration, keep-awake,
quick set logging with prefill, and an in-memory summary. Constraints: Expo Go on Android and the
release APK; no JavaScript in the background; strict layering (module domains never import each
other); `workout/domain` at 100 % coverage with property tests; no real timers in tests. The exact
signatures are in the stub files listed in `docs/sprints/sprint-3.md` "Interfaces"; this ADR
records why.

## Decisions

### 1. Engine state and reducer (T1)

- **One immutable `EngineState`** (`workout/domain/engine-state.ts`): the timeline, a `Phase`
  union (`idle` | running `countdown`/`work`/`rest` with a `StepRun` | `paused` with the run and
  `pausedAt` | `finished` with reason and instant), the workout start instant, `observedAt`, the
  **command log**, the list of step completions and the resumed pause total. Only instants are
  stored; remaining, elapsed, progress and totals are computed at a `now` (ADR-002 §1).
- **A timed step ends at `run.startedAt + duration + run.pausedFor`.** A hand-over happens at that
  instant, not at `now`, so no time is lost between steps and a long gap is caught up by one
  `advanceTo` that stops at the step running at `now`, at an open-ended step or at `finished`.
- **`TimerEngine`** (`timer-engine.ts`), built once by `createTimerEngine(registry)`:
  `apply(state, command, now): Result<Transition, CommandNotAllowedError>`,
  `advanceTo(state, now): Transition`, `replay(timeline, log)`, `allowedCommands(state)`,
  `timing(state, now)`, `progress(state, now)`. `Transition = { state, events }`; events are
  returned, never pushed, so the engine stays pure.
- **`apply` advances to `now` first**, then lets the phase's State handle the command. This makes
  "replay the command log" equal "apply incrementally" by construction (property-tested), and keeps
  one timing function (`advanceTo`, DoD item 4).
- **Ticks without counting:** `observedAt` is the last instant the state was advanced to; a
  `CountdownTick` is emitted for each whole second (3, 2, 1) whose instant lies in
  `(observedAt, now]`. Pauses freeze the step's remaining time, so a tick is neither lost nor
  repeated across a pause, and `advanceTo(t)` twice equals once.
- **Generic over steps:** the engine works on `S extends EngineStep` (`{ kind, duration | null }`),
  so tests play a timeline with an extra kind without touching production types.

### 2. Command log as the source of truth (T1, Sprint 4)

Accepted commands are values (`PlayerCommand`) appended with their instant (`RecordedCommand`) to
the append-only `CommandLog`. `TimerEngine.replay(timeline, log)` rebuilds the state. Sprint 4
persists the plan snapshot and the log on every command and replays them after the process was
killed (ADR-002 §5); no other state needs saving. Rejected: persisting the derived state (two
sources of truth, migrations on every engine change).

### 3. The active session and how presentation subscribes (T2)

- **`WorkoutSession`** (`workout/application/workout-session.ts`) is an application object created
  per workout by `StartWorkout`, which holds the single active session (A2; `workout.alreadyRunning`
  otherwise). It is owned by the player's view model and disposed when the player screen goes away.
  No global, no singleton outside the composition root.
- It is the **observable store**: `snapshot()` (same object until something changes) and
  `subscribe(listener)`. The view model uses React's `useSyncExternalStore(session.subscribe,
  session.snapshot)`. **No Zustand** (not installed): one screen consumes the state, the session
  already is the Observer subject, and a store would duplicate it (ADR-005 §6 reasoning). PLAN §2's
  mention of Zustand for workout state is superseded here; revisit if a second screen (e.g. a mini
  player on the tabs in a later sprint) needs the session.
- The summary is rendered by the player route itself when the snapshot's `record` is set, so no
  record has to travel between routes.
- **`Ticker` port** (`start(onTick): Unsubscribe`), interval adapter at `DISPLAY_TICK_INTERVAL`
  (250 ms) and a `ManualTicker` fake. A tick only calls `advanceTo(clock.now())` and publishes.

### 4. Step kinds: Strategy + Registry (T3)

`StepKindStrategy` (`step-kind.ts`) describes how a kind behaves: `runningPhase`,
`completesOnDone`, `emitsCountdownTicks`, `needsSetLog`, `isPlayedStep` (counted in "Step n of N",
progress, Back targets, "Next"). Durations are step data (`duration: null` = waits for Done), so
the timing rule is written once instead of once per kind. `createStepKindRegistry(strategies)` is
looked up by `step.kind`; the engine, position and progress code contain no `switch` on the kind.
A new kind (AMRAP) is one strategy plus one entry in the cue and label text tables (both keyed by
kind). Tests register a fake extra kind through the generic engine.

### 5. Event bus, Decorators, stale events (T4, T6)

- The bus lives in `workout/application` (`workout-event-bus.ts`), created per session with the
  cue subscribers from DI (`WorkoutCueSubscribersToken`). It carries `SessionEvent` = the engine's
  domain events plus the session's lifecycle events (`SessionBackgrounded`, `SessionForegrounded`,
  `SessionDisposed`), so keep-awake and voice react to the lifecycle as ordinary subscribers.
  Moving it to `shared` now was rejected (one user; YAGNI). Module-to-module events
  (`WorkoutCompleted` → stats, Sprint 5) get their own mediator then.
- Two **Decorators** wrap every cue subscriber at the composition root:
  `withErrorIsolation(subscriber, logger)` (a throw or `err` is logged once; the others and the
  timer are unaffected) and `withStaleEventFilter(subscriber, STALE_CUE_THRESHOLD)`.
- **Cue timing:** cues are produced when `advanceTo` runs on a tick, so the lag is at most one tick
  (250 ms) plus JS jitter, inside S3-13's "about a quarter second". `STALE_CUE_THRESHOLD` = 1 s.
- **One mechanism for the background:** while backgrounded the ticker is stopped, so no events are
  produced; on return one `advanceTo(now)` produces the catch-up events with their past instants,
  and every one older than 1 s is dropped by the same stale filter. Nothing else is needed.

### 6. Audio, speech, haptics, keep-awake (T5)

- **Packages** (one `npx expo install`, SDK 58): `expo-audio` ~58.0.12, `expo-speech` ~58.0.4,
  `expo-haptics` ~58.0.8, `expo-keep-awake` ~58.0.4. All four are in Expo Go and autolink into
  the release APK; none needs a development build. `expo-doctor` 20/20.
- **expo-audio config plugin deliberately not added** (`expo install` suggested it): it only adds
  microphone permission (`RECORD_AUDIO`) and background playback settings, which a playback-only
  app in the foreground does not need. Playback works without it; the library's own manifest only
  adds `MODIFY_AUDIO_SETTINGS`.
- **Beeps:** two WAV files (planned: short 880 Hz ≈ 120 ms, long 880 Hz ≈ 500 ms, 44.1 kHz; as
  built see §11 D1; mono 16-bit, each < 50 KB) generated in-repo by a small tested Node script (`tooling/sounds/`), so the licence
  is the project's own (no third-party asset). `AudioCuePlayer.prepare()` sets the audio mode and
  creates one player per sound at session start; `play` rewinds (`seekTo(0)`) and plays.
- **Audio mode (Q11):** `interruptionMode: 'duckOthers'`, `shouldPlayInBackground: false`. How
  the phone's TTS engine treats music varies by phone; checked in S3-24.
- **Speech (Q12):** `en-US`, passed to the adapter by the composition root. `speak` stops the
  current utterance first (no queue). `isAvailable()` checks `getAvailableVoicesAsync()` for an
  English voice; unavailable → a `voiceUnavailable` notice, beeps and vibration continue. The
  first utterance may be slow while the TTS engine warms up; accepted, measured in S3-24.
- **Haptics:** light (tick), medium (step start), success (completed) map to `impactAsync` /
  `notificationAsync`. **Keep-awake:** one named tag; activated on `WorkoutStarted` and
  `SessionForegrounded`, released on `WorkoutFinished` and `SessionDisposed` (A3).
- **Jest:** `expo-speech`, `expo-haptics`, `expo-keep-awake` run on jest-expo's automatic native
  mocks. `expo-audio` throws on import under the automock (it patches `AudioPlayer.prototype`), so
  tests that import it (directly or via the composition root) mock it with
  `test/support/in-memory-expo-audio.ts`, the same pattern as `expo-file-system`. Proven by
  `test/toolchain/cue-modules.test.ts`.
- Every port returns `Promise<Result<void, CueOutputError>>` and never throws; fakes and adapters
  pass the same contract suites (Liskov).

### 7. Set logs and prefill (T7)

- `SetLog` (`set-log.ts`) is `completed` (values, measured `duration`, `restTaken`, `completedAt`)
  or `skipped` (no values, Q6), with an origin (`stepIndex`, `exerciseStepId`, `blockPath`,
  `rounds`, `setNumber`). Field names follow PLAN §3 SetLog, values are canonical (kg, m), so
  Sprint 4 persists them without reshaping. One log per timeline step; latest wins after Back.
- `loggedFieldsOf(trackedMetrics)` decides the fields (reps / weight / distance among the tracked
  metrics, plus RPE always); validation lists every invalid field (`workout.invalidSetLog`).
- **Prefill = Chain of Responsibility of Strategies** (`set-log-prefill.ts`): each link fills only
  fields still empty; `TargetPrefill` → `PreviousSetPrefill` (Q2: target first). RPE is never
  prefilled (Q10). **Sprint 4 extension point:** `LastSessionPrefill` appended to the chain bound
  to `PrefillChainToken` at the composition root, no existing link changes.
- **Units:** `workout` domain and application stay canonical; presentation reads the preference
  with `useUnitPreferences` from `@modules/settings` (allowlisted edge, B2-5) and uses the shared
  weight / distance inputs.

### 8. `GetWorkoutPlan` and the leave guard (T8)

- `routines/application/get-workout-plan.ts`, exported through `@modules/routines`: returns
  `WorkoutPlan { routine, steps, exercises }` built with `resolveExercises` + `inspectRoutine`
  (the preview's path: one lookup, one flatten). Errors: `routines.notFound`, **new**
  `routines.notReady` (`RoutineNotReadyError` with the readiness issues), storage and exercise
  lookup errors. The workout application maps the plan 1:1 into the timeline (S3-05), taking names
  and tracked metrics from `exercises`.
- The player is a stack route, and leaving it is a navigation "leave", so S3-02's shared
  `useLeaveConfirmation` (`shared/ui`, over expo-router's `usePreventRemove`) fits; S3-02 stays.

### 9. App lifecycle and Sprint 3 background behaviour (T9)

`AppLifecycle` port in `shared/application/app-lifecycle.ts` (`current()`, `subscribe()`;
`active` | `background`, Android "inactive" counts as background), React Native `AppState` adapter
in `shared/infrastructure/app-state/`, `FakeAppLifecycle` in `test/fakes`, one contract suite.
Shared because Sprint 4 reuses it for notifications and persistence. In Sprint 3, on background
the session stops the ticker and publishes `SessionBackgrounded` (voice stops), schedules nothing;
on return it rebuilds with `advanceTo(now)` (§5) and restarts the ticker. A killed process loses
the workout (known limit until Sprint 4).

### 10. Patterns and why

| Pattern | Where | Problem it solves here |
|---|---|---|
| **State** | `phase-states.ts` (`PHASE_STATES`) | which commands each phase accepts and how time passes in it, without a phase × command `switch` |
| **Command** | `player-commands.ts`, command log | commands as values with instants: replay = incremental state; Sprint 4 persists the log |
| **Observer** | `workout-event-bus.ts`, session `subscribe` | engine events reach audio, voice, haptics, keep-awake and the UI without the engine knowing them |
| **Strategy + Registry** | `step-kind.ts` | per-kind behaviour without `switch`; a new kind is one registration |
| **Decorator** | `withErrorIsolation`, `withStaleEventFilter` | error isolation and stale-cue dropping around every subscriber without editing them |
| **Chain of Responsibility** | `set-log-prefill.ts` | prefill sources in priority order; Sprint 4 adds one link |
| **Adapter** | `workout/infrastructure/expo-*`, `IntervalTicker`, RN `AppState` adapter | Expo / RN APIs behind ports, faked in tests |
| **Factory** | `createTimerEngine`, `createStepKindRegistry`, `createTimeline`, `StartWorkout` (session) | build immutable services and per-workout sessions from DI |
| **MVVM** | `use-workout-player.ts` over `WorkoutSnapshot` | the screen formats, the session decides |

### 11. As built (design review 2026-12-23)

The implementation follows T1–T9 except for these recorded deviations
(`docs/sprints/sprint-3-review.md` has the findings):

- **D1 (T5) Beep specification.** `tooling/sounds/cue-sounds.js` writes `assets/sounds/beep-short.wav`
  (1000 Hz, 90 ms) and `beep-long.wav` (880 Hz, 450 ms), 22.05 kHz mono 16-bit, 5 ms linear fade,
  peak 0.6 of full scale (4 KB and 20 KB). A higher, shorter tick is easier to tell from the step
  beep; 22.05 kHz is ample for a pure tone and halves the size. A test requires the committed
  files to equal the generator output (`npm run sounds:generate`); `tooling/sounds/**/*.js` has a
  100 % coverage threshold like `tooling/exercise-db` (ADR-001 table updated).
- **D2 (T3) Player label wording.** `presentation/player-texts.ts` dispatches on `step.kind` with
  exhaustive `switch`es (`stepTitle`, `nextDetail`; a new kind is a compile error) but also with
  non-exhaustive tests (`targetTexts`, `displayKind`, `stepAnnouncement`) instead of the one
  kind-keyed table that `application/cue-texts.ts` uses. Accepted for Sprint 3 (formatting only,
  no behaviour); to be folded into one table before a new kind is added (backlog B3-7).
- **D3 (T2) Session split and start.** `workout-session.ts` holds the interface and dependencies;
  the Factory is `create-workout-session.ts`, helped by `session-snapshot.ts` (snapshot, record,
  `sameSnapshot`) and `session-set-logs.ts` (`SetLogBook`). `StartWorkout` also prepares the cue
  outputs (`prepare-cue-outputs.ts`; failures become `soundUnavailable` / `voiceUnavailable`
  notices on the snapshot) and serialises starts in flight, so a remount whose first start is
  disposed on arrival still starts.
- **D4 (T6) One staleness rule, two users.** `application/stale-events.ts` (`isStaleEvent`) is
  used by the cue filter Decorator and by the set-log book: a set that ended unseen (background
  catch-up) opens no log sheet.
- **D5 (T7) Set-log book in application.** One log per step (latest wins), `restTaken` from the
  rest that follows a set, and the sheet open/close rules live in `application/session-set-logs.ts`
  as pure functions. They are domain rules and move to `workout/domain` (backlog B3-6).
- **D6 (T8) Leave guard extension.** `useLeaveConfirmation` gained `ask()` (dialog without a
  navigation attempt) and `leaveAfterConfirm` (the player's "End" stays to show the summary, Q9).
  `ask()` with the default `leaveAfterConfirm: true` switches the guard off without leaving; to be
  made impossible by type (backlog B3-5).
- **D7 (new) Shared cue outputs across sessions.** The four cue adapters are container singletons,
  while `prepare` / `release` and keep-awake on/off are per session and the old session's
  `SessionDisposed` deliveries and sound release run asynchronously after `dispose()`. Rule: **a
  new session may prepare its outputs only after the previous session's disposal deliveries have
  settled.** Enforced since M1 (2026-12-23): `dispose()` hands `onDispose` a never-rejecting
  `settled` promise (deliveries + sound release) and `StartWorkout` awaits it before
  `prepareCueOutputs`.
- T1, T4, T9 and §6 packages are built as decided (State `PHASE_STATES`, Strategy registry,
  Command log with replay, Observer bus with Decorators in the decided order, `AppLifecycle` port
  with RN adapter, fake and contract suite; `expo-audio` ~58.0.12, `expo-speech` ~58.0.4,
  `expo-haptics` ~58.0.8, `expo-keep-awake` ~58.0.4).

## Consequences

- All timing, commands, position, progress, logging rules and prefill are pure domain code with
  property tests; the application wires them to ports; Expo sits behind four adapters.
- One timing function, one flattening, one cue text table, one validation of set logs (DoD 4).
- Without Zustand the session must keep snapshot identity stable; covered by a session contract
  test shared with the scripted fake session.
- Background cues still depend on Sprint 4 (notifications); until then a locked phone is silent.
