# Sprint 3 — Timer engine & workout player

**Status:** **Done, waiting for user review and phone checklist** (2026-12-23).
**Design review:** `docs/sprints/sprint-3-review.md` (1 must-fix M1, backlog B3-5 to B3-11; ADR-006 Accepted).
**QA (Phase 3, 2026-12-23):** `docs/sprints/sprint-3-qa.md` (AC table, check results, phone checklist S3-24). Status: 21 of 21 stories pass (5 with a device part); S3-06, S3-07, S3-09 fixed with fast-check engine properties (B3-1, 2026-12-23); S3-23 skipped by the user's decision (2026-12-23); the phone checklist waits for the user.
**Source:** `PLAN.md` §1 (Steps, Timer and Metrics rows), §2 (expo-audio, expo-speech, expo-haptics, expo-keep-awake; Expo Go limitation), §3 "Core data model" (SetLog), §5 "Sprint 3"; `BACKLOG.md` epic E3 and "Carry-over from the Sprint 2 design review" (B2-4, B2-5); ADR-002 (timer strategy: timestamps, State, Command, Observer, background plan for Sprint 4); ADR-005 §1–2 (`flattenRoutine(ValidatedRoutine): StepList` in `routines/domain`, published through `@modules/routines`; `workout` maps the step list 1:1); Sprint 1 decision Q3 (RPE is never a tracked-metric default; it is optional per set when logging); rules in `docs/ENGINEERING_STANDARDS.md`.

## Sprint goal

The **Workout** tab comes alive. The user picks a **Ready** routine and starts it; a full-screen **player** walks through the exact step list the Sprint 2 preview shows: a short "Get ready" countdown, then each work step and rest with a **big countdown** (timed steps) or a big **Done** button (rep-based steps), the **current and next step**, **round and set counters** and a **progress bar**. **Pause / resume, skip, back** and **end workout** work at any time with one hand. The timer is **timestamp-based** (ADR-002): it never drifts, and after the app has been in the background its state is rebuilt from the clock. **Beeps** (3-2-1 and step changes), **spoken cues** ("Rest. Next: Squats"), **vibration** and **keep screen awake** accompany the workout. After each work set the user can **quickly log** reps, weight and RPE, prefilled from the set's targets (see Q1/Q2 for "last session"). At the end a **summary** shows the time and the logged sets.

Sessions and set logs are **not saved** this sprint (persistence, history and background notifications are Sprint 4, `PLAN.md` §5); see Q1 and Q3.

## Sprint demo criteria

1. In Expo Go on Android, open the **Workout** tab: it lists the Ready routines (with their estimated duration), including "Demo circuit" from Sprint 2 ("3 rounds of (Pushups 40 s / rest 20 s / Squats 12 reps) + 90 s rest between rounds"). Drafts are not startable.
2. Tap **Demo circuit** → **Start**. A **5 s "Get ready"** countdown (Q4) runs with the voice "Get ready. First: Pushups" and beeps at 3, 2, 1; the screen stays on.
3. **Pushups 40 s** counts down in large digits with "Round 1/3", "Step 1 of 11", the progress bar and "Next: Rest 20 s"; at 3-2-1 short beeps, at 0 a long beep + vibration and the voice "Rest. Next: Squats".
4. After the rest, **Squats · 12 reps** shows a **Done** button (no countdown, an elapsed time counting up). Tap **Done**: the 90 s rest between rounds starts immediately and the **log sheet** opens over it, prefilled with **12 reps** (from the target) and the weight target if any; enter RPE 8 and save.
5. In round 2, **pause** for about 10 s (the countdown stops, "Paused" is shown and announced), **resume**, **skip** the rest, then **back** to restart the current step (Q7). Lock the phone with the power button during a rest for about 30 s and unlock: the player shows the correct step and remaining time, with no sound while it was locked (Sprint 3 background behaviour, S3-15).
6. Finish the workout: the voice says "Workout complete", a success vibration, and the **summary** shows total time, work/rest time and the **6 logged sets** (3 × Pushups, 3 × Squats) with their values. The summary says that sessions are saved from the next sprint (Q3).
7. Start the routine again and **End workout** midway (with confirmation): the summary is marked "Ended early" (Q9).
8. The same works in the **release APK** from the Sprint 0.5 pipeline, updated in-app from Build 6 without losing exercises or routines.

Also shown at the review:
- `npx tsc --noEmit`, `npm run lint`, `npm test -- --coverage` results (real output); Stryker on `workout/domain` if the user allows the run (S3-23);
- ADR-006 Workout player (S3-25).

## Conventions used in this file

- **Module** says where the story lives: `workout` (new code in all four layers; today only a placeholder screen), `routines` (one new public use case), `settings` (public API only, for units), `shared`, `core`, `tooling`, `docs`. Layer in brackets.
- **Owner** is the agent that implements the story. Two owners means core-dev does domain/application/infrastructure and ui-dev does presentation, on separate files.
- Each acceptance criterion (AC) is written as Given/When/Then so it can become a test **before** implementation (outside-in: use-case or screen test first, then unit tests). ACs marked **(device)** cannot run in Jest and go into the manual phone checklist (S3-24). There are no automated end-to-end tests (user decision 2026-11-17).
- **Plan** = what `GetWorkoutPlan` (S3-03) returns for a Ready routine: a snapshot of the routine, its step list (`flattenRoutine`, ADR-005) and its exercises (name, tracked metrics). **Timeline** = the workout's own immutable list of engine steps, mapped 1:1 from the step list (S3-05) plus the lead-in countdown. **Step** = one entry of the timeline; its **kind** is `countdown`, `work-timed`, `work-reps` or `rest` (ADR-002 §2).
- **Phase** = what the player is doing: `idle`, `countdown`, `work`, `rest`, `paused`, `finished` (`work`/`rest` = running a step of that kind; ADR-002 §3 calls both "running(stepIndex)"; the architect fixes the representation, T1).
- **Instant** = epoch milliseconds from the `Clock` port. All times are **computed** from instants (ADR-002 §1); nothing counts ticks. Tests use `FakeClock`; no real timers.
- **Cue** = a sound, spoken text or vibration triggered by an engine event (Observer, ADR-002 §4). The cue wording below is a PO proposal (assumption A6); it lives in one place in code.
- **Countdown display:** remaining time is shown as `m:ss`, rounded **up** to whole seconds (a step with 0.4 s left shows `0:01`; `0:00` is never shown while a step runs). Elapsed time on rep-based steps is rounded **down**.
- **Set log** = what the user records for one completed (or skipped) work step: reps, weight, distance, RPE as applicable, plus the actual work duration measured by the timer. Field names follow `PLAN.md` §3 SetLog so Sprint 4 can persist it without reshaping.
- Weights and distances are entered and shown in the user's preferred units (Sprint 2 S2-14, read through `@modules/settings`), stored canonically (kg / m, full precision).
- Every named default (countdown length, 3-2-1 window, back threshold, tick interval, RPE bounds…) is a **named constant** in the domain or config, never a literal in the UI.
- Names of ports, files, DI tokens and error codes in ACs are proposals; the architect fixes the final ones in Phase 1.
- **Test files touched this sprint** that are listed in backlog item B2-2 (above 250 lines) are split by behaviour group in the same story, under green tests (the backlog rule "when next changed").
- "The reference phone" is the user's Android phone used for S2-26.

---

## Stories

### A. Carry-over and architecture

#### S3-01 — Explicit module dependency allowlist (carry-over B2-5)
**Module:** tooling (`tooling/eslint/boundary-policies.js`, boundary tests) · **Owner:** architect · **Status: in progress (started 2026-12-04, before Sprint 3 Phase 1)**
- **Given** the module graph `workout → routines → exercises`, `routines → settings`, `workout → settings` (units for logging), **When** the boundary policies are read, **Then** they contain an explicit allowlist of which module may import which other module's public API, and every other module-to-module import is a lint error.
- **Given** a boundary test, **When** a file in `routines` imports `@modules/workout` (the reverse direction), **Then** lint fails with a message naming the allowlist; **Given** `workout` imports `@modules/routines`, **Then** lint passes.
- **Given** the current code base, **When** `npm run lint` runs after the change, **Then** it passes without any new exception.
- **Given** a module imports another module's internal file (not `index.ts`), **Then** lint still fails as before (the allowlist adds to, never replaces, the public-API rule).

#### S3-02 — One leave-confirmation guard for screens with something to lose (carry-over B2-4)
**Module:** shared (ui), exercises (presentation), routines (presentation), workout (presentation) · **Owner:** ui-dev
The player's "End workout?" on Android back (S3-18) is the **third** screen that intercepts leaving (after the exercise form and the routine editor), so the rule of three applies.
- **Given** the shared guard (e.g. `useLeaveConfirmation` in `shared/ui`, name by the architect), **When** a screen passes "should confirm" plus the dialog texts and actions, **Then** leaving by Android back or header back shows the dialog, and the confirm action leaves; cancel stays.
- **Given** the exercise form and the routine editor, **When** they are switched to the shared guard, **Then** their existing "Discard changes?" tests pass unchanged (refactor under green tests).
- **Given** the player, **When** it uses the guard, **Then** it asks "End workout?" (S3-18) while the workout is not finished, and leaves without asking once it is finished.
- **Given** the change, **When** QA greps for the old per-screen leave handlers, **Then** none remain.
- If the architect rules in Phase 1 that the player needs a different mechanism (e.g. it is not a navigation "leave"), this story is dropped back to the backlog unchanged and the ruling is recorded.

#### S3-03 — Workout plan of a ready routine (`GetWorkoutPlan`, routines public use case)
**Module:** routines (application) · **Owner:** core-dev
As the player, I need the exact step list the preview shows, with exercise names, so that preview and workout can never disagree (ADR-005 §1).
- **Given** a saved Ready routine id, **When** `GetWorkoutPlan(routineId)` runs, **Then** it returns the routine snapshot, its step list produced by the one `flattenRoutine` (no second traversal) and every referenced exercise resolved once (name, tracked metrics, archived flag), using the same inspection path as the preview (`routine-inspection.ts`, DRY).
- **Given** a Draft routine, **When** it runs, **Then** `err` `routines.notReady` with the issues (the player never starts a draft, PLAN §3).
- **Given** an unknown id, **Then** `err` `routines.notFound`; **Given** a storage or exercise-lookup failure, **Then** `err` and the failure is logged through `Logger`.
- **Given** a routine step whose exercise was archived (Sprint 2 D2), **When** the plan is built, **Then** the routine is still playable and the exercise is resolved with its name.
- **Given** the use case, **When** it is exported, **Then** it is available only through `@modules/routines` (token + type), tested with in-memory fakes only; application coverage 100 % lines / ≥ 95 % branches.

### B. Workout domain (pure, `workout/domain`, 100 % coverage, property tests)

#### S3-04 — Timeline and step kinds (Strategy + Registry)
**Module:** workout (domain) · **Owner:** core-dev
- **Given** the four step kinds `countdown`, `work-timed`, `work-reps`, `rest`, **When** the engine needs to know how a kind behaves (has a fixed end, emits 3-2-1 ticks, needs a log, label for "Next: …"), **Then** it asks a **step-kind Strategy** looked up in a **Registry**; the engine contains no `switch` on step kind (a new kind such as AMRAP is one registration; test with a fake extra kind registered in a test registry).
- **Given** a timeline, **When** it is created, **Then** it is immutable (frozen), its first step is the lead-in `countdown` of `PRE_START_COUNTDOWN` (Q4), and every following step keeps its origin from the step list (path, rounds, set number, exercise reference, rest origin).
- **Given** a timeline, **When** asked for the step after index *i* ("Next: …"), **Then** it returns the next step or "none" at the end; the countdown step is never shown as "next".
- **Given** a `work-timed` or `rest` step, **Then** it has a fixed duration; **Given** a `work-reps` step, **Then** it has no end (it waits for **Done**, ADR-002 §3).

#### S3-05 — Map the plan 1:1 into the timeline
**Module:** workout (application) · **Owner:** core-dev
- **Given** a plan (S3-03), **When** it is mapped, **Then** the timeline has exactly one step per planned step, in the same order, plus the lead-in countdown at the start (no other steps added, none dropped, no tree walking in `workout`; ADR-005 §1).
- **Given** each planned step, **When** it is mapped, **Then** kind, duration or reps target, set position, rounds, rest origin and exercise reference are carried over unchanged, and the exercise name and tracked metrics come from the plan's resolved exercises.
- **Given** the demo routine, **When** it is mapped, **Then** the timeline has 12 steps: Get ready 5 s · Pushups 40 s · Rest 20 s · Squats 12 reps · Rest 90 s (between rounds) · … · Squats 12 reps.
- **Given** fast-check generated step lists, **Then** the mapping preserves length + 1 and the order of kinds.

#### S3-06 — Timer engine: timestamp-based state machine (State pattern)
**Module:** workout (domain) · **Owner:** core-dev
As the user, I want the timer to be exact even if the phone is slow or the app was away, so that my intervals are right.
- **Given** the engine, **When** it is built, **Then** it is a pure function `(state, command, now) → { state, events }` plus `advanceTo(state, now) → { state, events }`; each phase (`idle`, `countdown`, `work`, `rest`, `paused`, `finished`) is a State object or map entry that knows which commands it accepts (State pattern named in code; no large `switch` over phase × command, ADR-002 §3).
- **Given** `idle` and the `start` command at instant *t0*, **Then** the phase is `countdown` and the countdown step ends at *t0* + `PRE_START_COUNTDOWN`.
- **Given** a running timed step (countdown, work-timed, rest) that started at *s* with duration *d*, **When** `advanceTo(now)` with *now* ≥ *s* + *d*, **Then** the next step starts at exactly *s* + *d* (not at *now*), so no time is lost or gained between steps.
- **Given** a long gap (e.g. the app was away for 3 min), **When** `advanceTo(now)` runs once, **Then** it catches up through every timed step that ended in between, stopping at the step running at *now*, at the first `work-reps` step (it waits for Done) or at the end (`finished`).
- **Given** the last step ends, **Then** the phase is `finished` with reason `completed` and the finish instant is the step's end instant.
- **Given** any state, **When** remaining / elapsed time of the current step is asked at *now*, **Then** it is computed from instants: remaining = duration − (running time of the step excluding pauses); elapsed counts up for `work-reps`.
- **Given** fast-check timelines and increasing `now` sequences (ADR-002 §1 properties): remaining time never increases while running; elapsed + remaining = step duration for timed steps; `advanceTo(t)` twice equals once (idempotent); advancing to *t1* then *t2* equals advancing straight to *t2* (so rebuilding after background gives the same state); a run with no pauses or skips and every Done tapped at once lasts exactly the sum of the timed durations.
- **Given** the engine, **Then** it never reads `Date.now()` or timers; time comes only as `now` arguments (from the `Clock` port in the application layer).

#### S3-07 — Player commands: pause, resume, skip, back, done, end (Command pattern)
**Module:** workout (domain) · **Owner:** core-dev
- **Given** commands as values (`start`, `pause`, `resume`, `skip`, `back`, `done`, `end`), **When** they are applied, **Then** each is recorded with its instant in an append-only **command log**, and replaying the log over the timeline from `idle` gives the same state as applying the commands one by one (Command pattern named in code; this log is what Sprint 4 persists, ADR-002 §5).
- **Pause / resume:** **Given** a running step, **When** `pause` at *p* and `resume` at *r*, **Then** the phase is `paused` in between, remaining time does not change while paused, and the step (and everything after it) ends *r − p* later. Pause is allowed during the countdown and during rep-based steps (their elapsed time stops).
- **Skip:** **Given** a running step at *now*, **When** `skip`, **Then** the next step starts at *now*; a skipped work step is marked **skipped** for logging (S3-10). **Given** the countdown, **Then** the first step starts at *now*. **Given** the last step, **Then** the workout finishes with reason `completed`.
- **Done:** **Given** a `work-reps` step, **When** `done` at *now*, **Then** the step is completed (not skipped) and the next step starts at *now* (Q5). **Given** any other step kind, **Then** `done` is rejected (`err` `workout.commandNotAllowed`, state unchanged).
- **Back (Q7):** **Given** the current step has run less than `BACK_RESTART_THRESHOLD` (3 s), **When** `back`, **Then** the previous step (not the countdown) starts at *now* with its full duration; **Given** it has run 3 s or more, **Then** the current step restarts at *now*. **Given** the first work step, **Then** it restarts. A work step that is played again replaces its earlier log when it completes again (latest wins, S3-10).
- **While paused:** **Given** `paused`, **When** `skip` or `back`, **Then** the player moves to the new step and stays paused with its full remaining time; `done` is rejected while paused (resume first).
- **End early (Q9):** **Given** any phase except `idle` / `finished`, **When** `end`, **Then** the phase is `finished` with reason `ended`, and no further step starts.
- **Given** an illegal command for the phase (e.g. `resume` while running, anything after `finished`), **Then** `err` `workout.commandNotAllowed` and the state is unchanged (never an exception, never a silent change).
- **Given** fast-check command sequences, **Then**: the step index stays within the timeline; total paused time is never counted as step time; replaying the command log equals the incremental state.

#### S3-08 — Position and progress
**Module:** workout (domain) · **Owner:** core-dev
- **Given** the current step, **When** the position is asked, **Then** it returns "step *n* of *N*" (work and rest steps, countdown excluded), "Round *r*/*R*" for every enclosing repeating block (outermost first, as the preview), "Set *s*/*S*" when S > 1, and the next step (kind, exercise name, duration or reps target).
- **Given** progress, **When** it is asked at *now*, **Then** it is a fraction 0–1 = (completed steps + fraction of the current timed step) / *N* (assumption A4; rep-based steps count as 0 until done); it never decreases while running except after `back`.
- **Given** `finished`, **Then** progress is 1 for `completed`; for `ended` it is the value at the end instant.
- **Given** the demo timeline, **When** Squats of round 2 runs, **Then** the position is "Step 7 of 11 · Round 2/3" and the next step is "Rest 90 s · between rounds".

#### S3-09 — Engine events for cues (Observer source)
**Module:** workout (domain) · **Owner:** core-dev
- **Given** a transition, **When** the engine applies a command or `advanceTo`, **Then** it returns the domain events it produced, in time order, each with its instant: `WorkoutStarted`, `StepStarted` (step + next step), `CountdownTick` (3, 2, 1 seconds left), `StepCompleted` (completed / skipped), `WorkoutPaused`, `WorkoutResumed`, `WorkoutFinished` (completed / ended).
- **Given** a timed step (countdown, work-timed, rest) of at least `COUNTDOWN_TICK_WINDOW` (3 s), **When** time passes its last 3 s, **Then** exactly one `CountdownTick` is emitted for each of 3, 2, 1; **Given** a shorter step, **Then** only the ticks that fit; **Given** a `work-reps` step, **Then** none (A6).
- **Given** a pause in the middle of the 3-2-1 window, **When** resumed, **Then** no tick is emitted twice or lost.
- **Given** `advanceTo` over a long gap, **Then** the events carry the instants at which they happened, so the application can tell **stale** events (older than `STALE_CUE_THRESHOLD`) from live ones (S3-15 drops stale cues).
- **Given** fast-check runs, **Then** each `StepStarted` is followed by exactly one `StepCompleted` for the same step before the next `StepStarted`, and `WorkoutFinished` is the last event, emitted once.

#### S3-10 — Set logs: values, validation and prefill (Strategy chain)
**Module:** workout (domain) · **Owner:** core-dev
As the user, I want each set to be logged with almost no typing, so that I can log during a short rest.
- **Given** a completed work step, **When** its log is created, **Then** it holds: exercise id, step origin (exercise step id, set number, rounds, path), status `completed`, the **actual work duration** computed from instants (pauses excluded), the completion instant, and fields for the exercise's tracked metrics among reps / weight / distance, plus **RPE on every work set** (optional, Sprint 1 decision Q3). Time is never typed: it comes from the timer.
- **Given** a skipped work step, **Then** its log has status `skipped` and no values (Q6).
- **Given** prefill (Q2), **When** the log values are proposed, **Then** they come from a **chain of prefill strategies** (named in code): 1. the set's targets (reps, weight, distance); 2. for fields still empty, the previous completed set of the same exercise step in this workout; 3. (Sprint 4, Q1) the same set in the last session, added as one more strategy without editing the others. RPE is never prefilled (Q10). A `work-reps` step with "until done" has no reps prefill unless step 2 provides one.
- **Given** a completed work step that the user does not edit, **Then** it is logged with the prefilled values (Q6).
- **Given** values entered by the user, **When** they are validated, **Then**: reps is a whole number 0–`MAX_LOGGED_REPS`; weight and distance are finite and ≥ 0 (shared `Weight` / `Distance` value objects); RPE is between `RPE_MIN` 1 and `RPE_MAX` 10 in steps of 0.5 (Q10); otherwise `err` `workout.invalidSetLog` listing **every** invalid field.
- **Given** a work step played again after `back`, **When** it completes again, **Then** its new log replaces the earlier one (one log per timeline step).
- **Given** the demo, **When** a Squats set completes, **Then** the prefill is 12 reps (target) and empty RPE; **Given** Pushups (timed, tracks reps, no reps target), **Then** reps is empty on set 1 and, on sets 2 and 3, the reps logged on the previous Pushups set.
- **Given** fast-check values, **Then** a log that passes validation round-trips through its factory unchanged, and every rejected log names at least one field.

### C. Application and infrastructure

#### S3-11 — Workout session use cases and the display ticker
**Module:** workout (application) · **Owner:** core-dev
- **Given** a Ready routine id, **When** `StartWorkout` runs, **Then** it loads the plan (S3-03), maps the timeline (S3-05), applies `start` at `clock.now()` and returns the first snapshot; **Given** `routines.notReady` / `routines.notFound` / a storage failure, **Then** it returns that `err` and nothing starts.
- **Given** a workout is already running, **When** another start is requested, **Then** `err` `workout.alreadyRunning` (one active workout at a time; A2).
- **Given** a running workout, **When** a player command is dispatched, **Then** it is applied with `clock.now()`, the produced events are published on the workout **event bus**, and the new snapshot (phase, current/next step, remaining or elapsed, position, progress, pending log) is returned to subscribers of the session (presentation).
- **Given** the `Ticker` port (interval adapter + manual fake, ADR-002 §1), **When** it ticks, **Then** the session calls `advanceTo(clock.now())`, publishes the events and the snapshot; the ticker never changes timer state by itself (a skipped or late tick changes nothing but the redraw time).
- **Given** `LogSet(stepIndex, values)`, **When** it runs, **Then** it validates through the domain (S3-10) and replaces the pending prefilled log; `err` leaves the previous log.
- **Given** the workout finishes or ends, **Then** the session returns a **workout record** (routine snapshot, start and finish instants, finish reason, total / work / rest / paused time, all set logs) for the summary; it is kept in memory only (Q3), and the ticker is stopped.
- **Given** the use cases, **When** tested, **Then** only fakes are used (`FakeClock`, manual ticker, fake routines plan source, recording subscribers); application coverage 100 % lines / ≥ 95 % branches.

#### S3-12 — Cue subscribers and ports (Observer + Decorator)
**Module:** workout (application) · **Owner:** core-dev
- **Given** the event bus, **When** events are published, **Then** each cue is a separate subscriber behind its own port: `AudioCueSubscriber` → `AudioCuePlayer` (short beep, long beep), `VoiceCueSubscriber` → `SpeechSynthesizer`, `HapticCueSubscriber` → `HapticFeedback`, `KeepAwakeSubscriber` → `ScreenKeepAwake`; a new cue type is a new subscriber, the engine and the bus do not change (Observer named in code).
- **Given** the cue table (A6): `CountdownTick` → short beep + light haptic; `StepStarted` → long beep + medium haptic + voice ("Pushups, 40 seconds" / "Squats, 12 reps" / "Squats, until done" / "Rest. Next: Squats" / "Rest" when nothing follows / "Get ready. First: Pushups"); `WorkoutPaused` → voice "Paused"; `WorkoutResumed` → voice "Go"; `WorkoutFinished` completed → voice "Workout complete" + success haptic; ended → no voice. **When** each event is published, **Then** the recording fakes receive exactly these calls in order. The wording lives in one place (a cue text table).
- **Given** a new voice cue, **When** speech is still speaking the previous one, **Then** the previous utterance is stopped first (no queue building up).
- **Given** one subscriber throws or returns an error, **When** an event is published, **Then** the other subscribers still receive it, the timer is unaffected, and the error is logged once through `Logger` (error-isolating **Decorator** around subscribers, ADR-002 §4).
- **Given** `WorkoutStarted`, **Then** keep-awake is activated; **Given** `WorkoutFinished` or the session being disposed (player left), **Then** it is released (A3: it stays on while paused).
- **Given** stale events (S3-09, S3-15), **Then** cue subscribers ignore them; the UI snapshot still updates.

#### S3-13 — Expo adapters: sound and voice (expo-audio, expo-speech)
**Module:** workout (infrastructure), core (DI), assets · **Owner:** core-dev (architect adds the packages in Phase 1)
- **Given** `AudioCuePlayer`, **When** the expo-audio adapter plays a short or long beep, **Then** it plays a bundled asset (preloaded at session start, not on first beep), from the start even if the previous beep is still playing; asset licence recorded (generated in-repo or CC0, architect T5).
- **Given** other audio playing on the phone (music), **When** a cue plays, **Then** the adapter uses the audio mode chosen in Q11 (recommended: lower the other audio briefly, then restore it) **(device)**; in Jest, the adapter is tested against the mocked native boundary for the mode it sets.
- **Given** `SpeechSynthesizer`, **When** the expo-speech adapter speaks, **Then** it uses the language of Q12 (recommended `en-US`) and stops the current utterance before a new one; **Given** no voice for that language is available, **Then** it reports "unavailable" once (the player shows a one-line hint, S3-17) and the beeps and vibration keep working.
- **Given** each adapter, **When** the native call fails, **Then** it returns an error (never throws) and the subscriber Decorator logs it.
- **Given** each port, **When** its contract suite runs, **Then** the fake and the adapter (mocked native module boundary) pass the same suite (Liskov); infrastructure coverage ≥ 90 %.
- **Given** the reference phone in Expo Go, **When** a workout runs, **Then** beeps are audible at media volume, the voice speaks the cue texts in English, and 3-2-1 beeps arrive within about a quarter of a second of the displayed second change **(device)**.

#### S3-14 — Expo adapters: vibration and keep screen awake (expo-haptics, expo-keep-awake)
**Module:** workout (infrastructure), core (DI) · **Owner:** core-dev
- **Given** `HapticFeedback`, **When** a light, medium or success haptic is requested, **Then** the expo-haptics adapter calls the matching API; failures are returned, not thrown.
- **Given** `ScreenKeepAwake`, **When** activated and released, **Then** the expo-keep-awake adapter activates and deactivates with one named tag, and releasing twice is harmless.
- **Given** each port, **Then** fake and adapter pass the same contract suite; the composition root wires all four cue adapters and the interval `Ticker` (composition-root test).
- **Given** the reference phone, **When** a workout runs, **Then** the phone vibrates at each step change and the screen does not turn off during a step longer than the phone's screen timeout, also while paused; after the summary appears, the normal screen timeout applies again **(device)**.

#### S3-15 — Background and return in Sprint 3 (no notifications yet)
**Module:** workout (application, infrastructure), shared (application port for app state, architect T9) · **Owner:** core-dev
Background and lock-screen cues are Sprint 4 (`PLAN.md` §5, ADR-002 §5). This story defines what happens **until then**.
- **Given** a running workout, **When** the app goes to the background (home button, app switch, power button), **Then** the cue subscribers are suspended at once (no beep, voice or vibration from the background, even if JavaScript still runs for a while), the ticker stops, and **no notification is scheduled**.
- **Given** the app returns after *g* seconds, **When** it becomes active, **Then** the state is rebuilt with `advanceTo(clock.now())` (S3-06): the player shows the step that is running now with the correct remaining time; timed steps that ended in between are completed (and auto-logged with their prefill, S3-10); the catch-up stops at a rep-based step, which then waits for Done.
- **Given** the return, **Then** cues for transitions that happened in the background are **not replayed** (stale events, S3-09); the 3-2-1 and step-change cues continue normally from then on; keep-awake is re-activated.
- **Given** a paused workout, **When** the app is in the background and returns, **Then** it is still paused with the same remaining time.
- **Given** the workout would have finished while in the background, **When** the app returns, **Then** the summary is shown with the finish instant of the last step (not the return instant).
- **Given** Android kills the app process while it is in the background, **When** the app starts again, **Then** the workout is gone and the Workout tab shows its normal list (resuming a killed workout is Sprint 4, ADR-002 §5); this is stated in the phone checklist as a known limit.
- **Given** the reference phone, **When** the screen is locked with the power button during a 20 s rest for about 30 s and unlocked, **Then** there was no sound while locked, and the player shows the following step with the correct remaining time, without a burst of old cues **(device)**.

### D. Presentation

#### S3-16 — Workout tab: choose a ready routine and start
**Module:** workout (presentation), app · **Owner:** ui-dev
- **Given** Ready routines, **When** the Workout tab opens, **Then** it lists them (from the routines public `ListRoutines`, no own readiness rule) with name and estimated duration ("about 8 min"); the Sprint 0 "Coming soon" placeholder is gone.
- **Given** Drafts exist, **Then** they are not listed as startable; a line "2 routines need fixing in Routines" links to the Routines tab.
- **Given** no Ready routine, **Then** an empty state "No ready routines yet" with a button to the Routines tab.
- **Given** loading or a failure, **Then** the loading state, or the inline `ErrorState` with **Retry**.
- **Given** I tap a routine, **When** I confirm **Start**, **Then** the player opens as a full-screen stack route (e.g. `app/workout/[routineId].tsx`, thin route) and the workout starts (S3-11). **Given** the routine became a Draft or was deleted meanwhile, **Then** the player shows an error ("This routine can't be started: it has problems" / "Routine not found") with **Back**, and nothing starts.
- **Given** I come back to the tab, **Then** the list reflects routines edited in the meantime (refresh on focus, as Sprint 2).

#### S3-17 — Player screen: countdown, current and next step, counters, progress
**Module:** workout (presentation) · **Owner:** ui-dev
- **Given** a timed step, **When** the player renders, **Then** the remaining time is the largest element on screen (`m:ss`, rounded up, tabular digits), with the step name (exercise name or "Rest" / "Get ready"), "Set 2/4" when S > 1, "Round 2/3" per repeating block, "Step 7 of 11", the progress bar (shared `ProgressBar`) and "Next: Squats · 12 reps" / "Next: Rest 90 s" / "Last step".
- **Given** a `work-reps` step, **Then** it shows the reps target ("12 reps" or "Until done"), the targets for weight / distance in preferred units, an elapsed time counting up, and a large **Done** button instead of the countdown.
- **Given** a rest step, **Then** it is visually distinct from work (theme colour + the word "Rest", never colour alone).
- **Given** the view model, **When** it is tested, **Then** all values come from the session snapshot (S3-11): the screen does no time math, counting or step logic (MVVM); tests use the fake clock and manual ticker and query by accessibility label.
- **Given** the device in dark mode, **When** the player renders, **Then** it uses the dark theme and the countdown, step name and buttons meet the 4.5:1 contrast check already used for the theme (light mode likewise).
- **Given** TalkBack, **When** the step changes or the workout pauses, **Then** the change is announced once ("Rest, 20 seconds. Next: Squats"); the countdown is not announced every second.
- **Given** plan loading, **Then** a loading state; **Given** a start error (S3-16) or a failed cue adapter, **Then** the error state, or for cues only a one-line non-blocking hint ("Voice cues unavailable on this phone"), and the timer keeps running.
- **Given** the reference phone, **When** a workout runs, **Then** the countdown updates smoothly every second without visible stutter **(device)**.

#### S3-18 — Player controls: pause, resume, skip, back, done, end (one-handed)
**Module:** workout (presentation) · **Owner:** ui-dev
- **Given** the player, **When** it renders, **Then** **Pause/Resume** (one toggle), **Skip**, **Back** and (on rep-based steps) **Done** are in the bottom third of the screen, each at least the theme's large touch size, reachable with the thumb; **End workout** is separate (top or behind a menu) so it is not hit by accident.
- **Given** each control, **When** tapped, **Then** it dispatches the matching command (S3-07) through the view model; controls not allowed in the current phase are disabled and announced as disabled (e.g. Done while paused), never hidden behind `if` logic that re-implements the engine rules (enabled state comes from the snapshot).
- **Given** **End workout** or Android back while the workout is not finished, **When** tapped, **Then** "End workout? Your n logged sets are shown in the summary." with **Keep going** / **End** (shared guard, S3-02); **End** dispatches `end` and shows the summary marked "Ended early" (Q9).
- **Given** paused, **Then** the screen shows "Paused" prominently and the countdown is frozen.
- **Given** the reference phone held in one hand, **When** pause, skip, back and Done are used during the demo, **Then** each is reachable with the thumb of the holding hand **(device)**.

#### S3-19 — Quick set logging
**Module:** workout (presentation) · **Owner:** ui-dev
- **Given** a work step completes (time over or **Done**), **When** the next step starts, **Then** a compact **log sheet** opens over the player for that set (Q5): exercise name, "Set 2/4 · Round 1/3", and fields only for the exercise's tracked reps / weight / distance plus RPE, prefilled per S3-10, in preferred units (shared inputs from Sprint 2, S2-15), with **Save** and **Close**; the timer keeps running behind it and the next step's countdown stays visible.
- **Given** I tap **Close** or ignore the sheet, **Then** the set stays logged with the prefilled values (Q6); **Given** I change values and **Save**, **Then** `LogSet` stores them; invalid values show the domain's field messages next to the fields and nothing is stored.
- **Given** RPE, **When** it is entered, **Then** it is chosen from the scale of Q10 (e.g. a row of chips 6, 6.5, … 10 plus "lower"), optional, accessible by label "RPE".
- **Given** the next work step starts while the sheet is still open, **Then** the sheet closes, keeping what was prefilled or already saved, and does not cover the Done button of a rep-based step.
- **Given** several sets ended while the app was in the background (S3-15), **When** it returns, **Then** no stack of sheets opens; those sets are in the summary with their prefilled values.
- **Given** the last work step completes and the workout finishes, **Then** its log is editable on the summary (S3-20) instead of a sheet.

#### S3-20 — Workout summary (in memory this sprint)
**Module:** workout (presentation) · **Owner:** ui-dev
- **Given** the workout finished or ended, **When** the summary shows, **Then** it shows the routine name, "Completed" or "Ended early", total time, work time, rest time and paused time (from the workout record, S3-11), and the list of sets per exercise with their logged values (skipped sets marked "Skipped").
- **Given** a set in the summary, **When** I tap it, **Then** I can edit its values with the same fields and validation as the log sheet.
- **Given** the summary, **Then** a note says "Workouts are saved to your history from the next update" (Q3 wording by the user's answer); **Done** returns to the Workout tab and the record is discarded.
- **Given** the summary is shown, **Then** keep-awake is released (S3-12) and the leave guard no longer asks.

### E. Wiring, verification and documentation

#### S3-21 — Workout tab and player wiring (DI, routes)
**Module:** core (DI), app, workout (index) · **Owner:** core-dev + ui-dev
- **Given** the composition root, **When** the app starts, **Then** the workout use cases, event bus, cue subscribers, adapters and ticker are registered through tokens and resolved by presentation only through the container hook (composition-root tests); no presentation file imports `workout/infrastructure` or an Expo cue module (lint).
- **Given** the routes, **When** they are read, **Then** `app/(tabs)/index.tsx` and the player route are thin (re-export a screen from `@modules/workout`).

#### S3-22 — Demo workout acceptance test (Jest, no E2E)
**Module:** workout (presentation, application), test · **Owner:** ui-dev (QA reviews)
- **Given** the Workout tab wired to in-memory fakes (the Sprint 2 demo routine saved, exercises "Pushups" tracking reps and "Squats" tracking weight + reps), `FakeClock`, a manual ticker and recording cue fakes, **When** the test starts "Demo circuit", advances the clock through the whole workout, taps **Done** on each Squats set, enters RPE 8 on the first Squats sheet, pauses for 10 s in round 2 and finishes, **Then**: the recorded cues match the cue table (A6) in order (incl. "Get ready. First: Pushups", "Rest. Next: Squats", 3-2-1 beeps, "Workout complete"); the summary shows "Completed", 6 sets with the expected values (Squats 12 reps, set 1 RPE 8) and a total time of countdown + timed steps + time to each Done + 10 s pause.
- **Given** a second scenario, **When** the test backgrounds the app (fake app-state port) during a rest for 60 s and returns, **Then** no cue was recorded while backgrounded, none is replayed, and the player shows the correct step and remaining time.
- **Given** this test, **When** it is written, **Then** it is written **first** (outside-in) and seen failing before the player exists (TDD evidence recorded in this file at the time, not reconstructed later; lesson from B2-7).

#### S3-23 — Mutation testing on `workout/domain`
**Module:** tooling · **Owner:** qa-engineer
- **Given** the end of the sprint, **When** QA is ready, **Then** QA **asks the user before running Stryker** (memory limits on the development machine) and, if allowed, runs it scoped to `src/modules/workout/domain`, one worker, memory-capped (command in sprint-1 "Mutation testing"); score ≥ 80 %, surviving mutants listed and killed test-first.
- **Given** the user allows a second run, **Then** the pending `src/modules/exercises/domain` run (S1-08.11, S2-25.2) is done the same way; otherwise it stays in the backlog.

#### S3-24 — Phone checklist (manual, Expo Go and release APK)
**Module:** tooling (manual checklist) · **Owner:** qa-engineer
- **Given** the reference phone, **When** QA writes the checklist (Phase 3, run by the user), **Then** it covers: demo criteria 1–8; every **(device)** AC of S3-13 to S3-18; beeps and voice with music playing in another app (Q11); voice when the phone has no English voice installed (if checkable); media volume at 0 (only vibration remains); screen off by power button during work and rest (S3-15); the app switched away for longer than a whole step; a killed app (known limit, S3-15); dark mode; TalkBack announcements and the controls with TalkBack on; one-handed use; the release APK update from Build 6 keeping exercises and routines.
- **Given** the results, **When** the QA report is written, **Then** it lists phone model, Android version, Expo Go version, build numbers and every failed step, and records measured cue lag if noticeable.

#### S3-25 — ADR-006: Workout player
**Module:** docs · **Owner:** architect
- **Given** `docs/adr/006-workout-player.md`, **When** it is read, **Then** it records: the engine state representation and reducer signature (T1); the command log as source of truth and how Sprint 4 persists and replays it; where the active session lives and how presentation subscribes (T2, Zustand or not); the step-kind registry (T3); the event bus, subscriber Decorator and stale-event rule (T4, T6); the audio assets, audio mode, speech behaviour and their Expo Go limits (T5); the set log model and the prefill chain with its Sprint 4 extension point (T7); `GetWorkoutPlan` (T8); the app-state port and Sprint 3 background behaviour (T9); new dependencies and that each works in Expo Go and the release APK.
- **Given** the patterns used (State, Command, Observer, Decorator, Strategy + Registry, Chain of Responsibility for prefill, Adapter, MVVM), **When** the ADR is read, **Then** each is named with the problem it solves here.

---

## Work split

**Phase 0 — done.** S3-01 (architect, B2-5 committed).

**Phase 1 — architect — done 2026-12-05** (rulings under "Decisions", stubs and ownership under "Interfaces" below, ADR-006 Proposed).
- Rulings on T1–T9 below, recorded in "Architect rulings".
- Interfaces: workout domain types (timeline, step kinds, phases, commands, events, set log), application ports (`AudioCuePlayer`, `SpeechSynthesizer`, `HapticFeedback`, `ScreenKeepAwake`, `Ticker`, app-state port), use-case signatures, DTOs (snapshot, workout record), error codes, DI tokens, and the routines `GetWorkoutPlan` contract, as type-only stub files (as in Sprints 1–2).
- Add the dependencies in one `npx expo install` (expo-audio, expo-speech, expo-haptics, expo-keep-awake; Zustand only if T2 needs it), keep `npx expo-doctor` green, prove in a toolchain test that they load in Jest with their mocks. Draft ADR-006.

**Phase 2 — core-dev and ui-dev in parallel, on files that don't overlap** (exact paths fixed by the architect in Phase 1).

| Story | core-dev | ui-dev |
|---|---|---|
| S3-02 Leave-confirmation guard | — | all |
| S3-03 `GetWorkoutPlan` | all | — |
| S3-04 Timeline and step kinds | all | — |
| S3-05 Plan → timeline | all | — |
| S3-06 Engine | all | — |
| S3-07 Commands | all | — |
| S3-08 Position and progress | all | — |
| S3-09 Engine events | all | — |
| S3-10 Set logs and prefill | all | — |
| S3-11 Session use cases, ticker | all | — |
| S3-12 Cue subscribers | all | — |
| S3-13 Audio + voice adapters | all | — |
| S3-14 Haptics + keep-awake adapters | all | — |
| S3-15 Background and return | all | — |
| S3-16 Workout tab | — | all |
| S3-17 Player display | — | all |
| S3-18 Player controls | — | all |
| S3-19 Set logging sheet | (S3-10, S3-11) | all |
| S3-20 Summary | (S3-11) | all |
| S3-21 DI and routes | registrations | routes |
| S3-22 Demo acceptance test | — | all (written first) |

**Order inside Phase 2.** core-dev's **first** deliverable unblocks ui-dev: a fake workout session (implementing the session interface over a scripted snapshot sequence) and the `GetWorkoutPlan` fake, plus builders in `test/builders/` for timelines and snapshots. Until then ui-dev does S3-02, S3-22 (red) and presentational components with plain view props.

core-dev first deliverable: done (2026-12-05) — `FakeWorkoutSession` (`new FakeWorkoutSession(first, ...next)`, `showNext`/`show`, `respondTo`, `respondToLogSet`, records `dispatched`/`loggedSets`/`closedLogSheets`/`disposeCount`), `FakeGetWorkoutPlan`, `ManualTicker`, `FakeAppLifecycle`, `RecordingAudioCuePlayer`/`RecordingSpeechSynthesizer`/`RecordingHapticFeedback`/`FakeScreenKeepAwake` (`failOn(method)`), builders `aWorkoutSnapshot()`/`aWorkoutRecord()`, `aDemoTimeline()`/`aTimedWorkStep()`/`aRepsWorkStep()`/`aRestTimelineStep()`, `aWorkoutPlan()`, `aCompletedSetLog()`/`aSetLogEntry()`, `aWorkoutTimeline()` arbitrary.

**Phase 3 — qa-engineer.** Verify every AC, run `npx tsc --noEmit`, `npm run lint`, `npm test -- --coverage`, `npx expo-doctor`, ask the user about Stryker (S3-23), write the S3-24 checklist.

**Architect closes** with ADR-006 finalised and a design review of all stories.

---

## Interfaces (Phase 1, architect, 2026-12-05)

Type-only stubs (plus tokens and named constants, each with a token/constant test) are committed; their TSDoc names the functions Phase 2 implements and the rules they honour. **Read the stub for the exact signature**; do not change a stub's public shape without the architect (record the change here).

### Files per layer (S = stub exists; others are created in Phase 2)

| Layer | Files |
|---|---|
| `routines/application` | S `get-workout-plan.ts` (`GetWorkoutPlan`, token, deps); S `routine-dtos.ts` (+`WorkoutPlan`); S `routine-errors.ts` (+`RoutineNotReadyError`, `GetWorkoutPlanError`); exported from `routines/index.ts` |
| `workout/domain` | S `workout-constants.ts` (+test); S `timeline.ts` (`EngineStep`, `TimelineStep` union, `Timeline`; `createTimeline`, `stepAfter`); S `step-kind.ts` (`StepKindStrategy`, `StepKindRegistry`; `createStepKindRegistry`, `BUILT_IN_STEP_KINDS`); S `engine-state.ts` (`EngineState`, `Phase`, `StepRun`, `StepCompletion`, `StepTiming`); S `player-commands.ts` (`PlayerCommand`, `CommandLog`, `CommandNotAllowedError`); S `workout-events.ts` (`WorkoutEvent`); S `timer-engine.ts` (`TimerEngine`, `Transition`; `createTimerEngine`); S `phase-states.ts` (`PhaseState`; `PHASE_STATES`); S `position.ts` (`StepPosition`; `positionOf`); S `workout-totals.ts` (`WorkoutTotals`; `workoutTotals`); S `set-log.ts` (`SetLog`, `SetLogValues`, `LoggedField`, `InvalidSetLogError`; `loggedFieldsOf`, `validateSetLogValues`, factories); S `set-log-prefill.ts` (`PrefillStrategy`, `PrefillContext`; `TargetPrefill`, `PreviousSetPrefill`, `DEFAULT_PREFILL_CHAIN`, `prefillSetLog`) |
| `workout/application` | S ports `audio-cue-player.ts`, `speech-synthesizer.ts`, `haptic-feedback.ts`, `screen-keep-awake.ts`, `ticker.ts`; S `workout-services.ts` (registry, engine, prefill chain tokens); S `workout-event-bus.ts` (`WorkoutEventSubscriber`, `WorkoutEventBus`, `DeliveryContext`, subscribers token); S `session-events.ts`; S `workout-timing.ts` (`DISPLAY_TICK_INTERVAL`, `STALE_CUE_THRESHOLD`, +test); S `workout-errors.ts`; S `workout-snapshot.ts` (`WorkoutSnapshot`, `SetLogEntry`, `WorkoutNotice`); S `workout-record.ts`; S `workout-session.ts` (`WorkoutSession`, deps); S `start-workout.ts` (`StartWorkout`, token, deps); S `ports.test.ts`. Phase 2: `plan-to-timeline.ts` (S3-05), `create-workout-session.ts`, `create-workout-event-bus.ts`, `subscriber-decorators.ts`, `cue-texts.ts`, `audio-cue-subscriber.ts`, `voice-cue-subscriber.ts`, `haptic-cue-subscriber.ts`, `keep-awake-subscriber.ts` |
| `workout/infrastructure` | `expo-audio-cue-player.ts`, `expo-speech-synthesizer.ts`, `expo-haptic-feedback.ts`, `expo-screen-keep-awake.ts`, `interval-ticker.ts`, `cue-voice-config.ts` (`CUE_VOICE_LANGUAGE = 'en-US'`) |
| `shared` | S `application/app-lifecycle.ts`, S `application/subscription.ts` (`Unsubscribe`); `infrastructure/app-state/react-native-app-lifecycle.ts`; `ui/use-leave-confirmation.ts` (S3-02) |
| `workout/presentation` | `workout-screen.tsx` (tab list, S3-16), `use-startable-routines.ts`, `player-screen.tsx`, `use-workout-player.ts` (VM: StartWorkout + `useSyncExternalStore`, dispose on unmount), `player-display.tsx`, `player-controls.tsx`, `set-log-sheet.tsx`, `use-set-log-form.ts`, `rpe-chips.tsx`, `workout-summary.tsx`, `player-texts.ts`, `workout-routes.ts`, `demo-workout.acceptance.test.tsx` |
| `core`, `app`, assets, tooling | `core/di/workout-registrations.ts` (+test), `composition-root.ts` (+`AppLifecycle` in the core section); `core/presentation/app-stack.tsx` (player screen options: full screen, no tab bar, A1); `app/workout/[routineId].tsx`, `app/(tabs)/index.tsx`; `assets/sounds/beep-short.wav`, `beep-long.wav`; `tooling/sounds/` (generator + test) |

### Ownership (non-overlapping)

| Owner | Paths |
|---|---|
| **core-dev** | `src/modules/routines/application/get-workout-plan*`, routines `index.ts` application section; `src/modules/workout/{domain,application,infrastructure}/**`; workout `index.ts` domain + application sections; `src/shared/application/app-lifecycle.ts`, `src/shared/infrastructure/app-state/**`; `src/core/di/**`; `assets/sounds/**`, `tooling/sounds/**`, coverage policy glob for it; `test/fakes/**`, `test/contracts/**`, `test/builders/**` for workout and app lifecycle; `test/support/in-memory-expo-audio.ts` |
| **ui-dev** | `src/shared/ui/use-leave-confirmation.ts` (+ export in `shared/ui/index.ts`), `exercises/presentation/exercise-form-editor.tsx` and `routines/presentation/routine-editor-view.tsx` (switch to the guard only); `src/modules/workout/presentation/**`; workout `index.ts` presentation section; `src/core/presentation/app-stack.tsx`; `app/workout/**`, `app/(tabs)/index.tsx`; `test/support/workout-*-harness.tsx` |

**core-dev's first deliverable** (unblocks ui-dev): `test/fakes/fake-workout-session.ts` (implements `WorkoutSession` over a scripted list of snapshots, records dispatched commands and `logSet` calls), `test/fakes/fake-get-workout-plan.ts`, `test/fakes/manual-ticker.ts`, `test/fakes/fake-app-lifecycle.ts`, the four recording cue fakes, and `test/builders/timeline.builder.ts`, `workout-plan.builder.ts`, `workout-snapshot.builder.ts`, `set-log.builder.ts` (+ `timeline.arbitrary.ts` for property tests).

### Error codes

| Code | Type | Where |
|---|---|---|
| `routines.notReady` (new) | `RoutineNotReadyError` (`issues`) | `GetWorkoutPlan` |
| `routines.notFound`, routines storage / exercise lookup codes (existing) | `GetWorkoutPlanError` | `GetWorkoutPlan`, passed through by `StartWorkout` |
| `workout.commandNotAllowed` | `CommandNotAllowedError` (`details: { command, phase }`) | engine `apply`, `WorkoutSession.dispatch` |
| `workout.invalidSetLog` | `InvalidSetLogError` (`issues: { field, reason }[]`) | `validateSetLogValues`, `WorkoutSession.logSet` |
| `workout.unknownSetLog` | `UnknownSetLogError` | `WorkoutSession.logSet` |
| `workout.alreadyRunning` | `WorkoutAlreadyRunningError` | `StartWorkout` |
| `workout.cueOutputFailed` | `CueOutputError` (`details.output`) | the four cue ports (logged by the Decorator, never shown except as notices) |

### DI tokens

`shared.AppLifecycle`; `routines.GetWorkoutPlan`; `workout.AudioCuePlayer`, `workout.SpeechSynthesizer`, `workout.HapticFeedback`, `workout.ScreenKeepAwake`, `workout.Ticker` (ports); `workout.StepKindRegistry`, `workout.TimerEngine`, `workout.PrefillChain`, `workout.CueSubscribers` (built once by the composition root, subscribers already decorated); `workout.StartWorkout` (use case, the only workout token presentation resolves). Presentation also resolves `routines.ListRoutines` for the tab list and uses `useUnitPreferences` from `@modules/settings`.

### Contract suites (fake and adapter run the same suite)

`test/contracts/app-lifecycle.contract.ts`; `test/contracts/workout/audio-cue-player.contract.ts`, `speech-synthesizer.contract.ts`, `haptic-feedback.contract.ts`, `screen-keep-awake.contract.ts`, `ticker.contract.ts` (interval adapter under Jest fake timers vs `ManualTicker`), `workout-session.contract.ts` (`FakeWorkoutSession` vs the real session: snapshot identity is stable between changes, listeners called after each change, `dispose` idempotent, unsubscribe stops calls).

### Jest notes

- `expo-audio` must be mocked with `test/support/in-memory-expo-audio.ts` in every test that imports it directly or via the composition root (the jest-expo automock throws on import); the other three cue packages work on the automock. See `test/toolchain/cue-modules.test.ts`.
- Domain tests use `FakeClock` instants only; no `jest.useFakeTimers` outside the `IntervalTicker` contract run.

## Out of scope for Sprint 3

- **Background / lock-screen cues and scheduled notifications** (Sprint 4, ADR-002 §5). In Sprint 3 a backgrounded workout is silent and is rebuilt from timestamps on return (S3-15).
- **Saving sessions and set logs**, history, editing past logs, resuming a workout after the app was killed, free-form "quick workout" without a routine (Sprint 4).
- **Prefill from the last session**, unless the user answers Q1 differently (then it is re-planned with persistence).
- PR badges during workouts and stats (Sprint 5).
- Settings for sound / voice / vibration toggles, countdown length, voice language, theme (Sprint 6); Sprint 3 uses named constants and the device theme.
- Undo of logs, reordering or adding steps during a workout, changing the routine mid-workout.
- New step kinds (AMRAP, "rest the remainder of the minute" EMOM); custom sounds; media/lock-screen controls; wearables.
- Starting a workout from the routine editor or the routines list (Q8; the Workout tab is the entry point).
- Backlog items B2-1 (editor row memoisation), B2-3 (batch exercise reads) and B2-6 (editor dialog view model): Sprint 3 does not touch those files under the recommended answers. B2-2 applies only to files touched (Conventions).

---

## Definition of Done (every story, from `docs/ENGINEERING_STANDARDS.md` §6)

1. Meets all acceptance criteria in this file.
2. Respects the layer and module boundaries; `npm run lint` (including boundary rules and the S3-01 module allowlist) passes.
3. Developed with TDD (§4.1); `npx tsc --noEmit` and `npm test -- --coverage` pass with all per-layer coverage thresholds met (`workout/domain` 100 %).
4. No duplicated business logic; new extension points documented.
5. Architect design review done; significant decisions recorded as ADRs in `docs/adr/`.
6. Runs in Expo Go on Android.

For this sprint, item 6 means: the player works in Expo Go **and** in the release APK built by the Sprint 0.5 pipeline (which now bundles the four new Expo modules), including an in-app update from Build 6 that keeps all exercises and routines. Item 4 specifically means: one flattening (`routines`, ADR-005), one timing function (`advanceTo`), no step-kind `switch` outside the registry, cue wording in one table, set log validation only in the domain, prefill only in the strategy chain, readiness only in `routines`.

In addition, each agent report includes TDD evidence: the tests written first, confirmed to have been seen failing before the implementation (§4.1), **recorded in this file when the work is done** (not reconstructed later).

---

## Decisions

Already settled by `PLAN.md` / earlier decisions (not asked): the step list comes from the shared `flattenRoutine` and is mapped 1:1 (ADR-005 §1–2); only Ready routines can be played (PLAN §3); the timer is timestamp-based with a State machine, Command values and Observer cues (ADR-002 §1–4); background notifications and session persistence are Sprint 4 (PLAN §5); RPE is optional per set when logging and never a tracked-metric default (Sprint 1 Q3); English UI (Sprint 2 A1); units from the Sprint 2 preference (S2-14).

### PO assumptions (change on request; not changes to `PLAN.md`)

- **A1** — The player is a full-screen stack screen above the tabs; the tab bar is hidden while it is open.
- **A2** — One active workout at a time; it lives as long as the player screen (leaving = ending, with confirmation).
- **A3** — Keep-awake is on from start to finish, including while paused; released on the summary and when the player is left.
- **A4** — The progress bar counts steps (work and rest), with the running timed step contributing its elapsed fraction; rep-based steps count only when done. No time estimate is used for progress.
- **A5** — Pause, skip and back are allowed in every running phase including the countdown; Done only on running rep-based steps.
- **A6** — Cue table: 3-2-1 as short beeps (not spoken) in the last 3 s of every timed step (countdown, timed work, rest); a long beep + medium vibration at every step start; voice at every step start ("Pushups, 40 seconds", "Squats, 12 reps", "Squats, until done", "Rest. Next: Squats", "Rest", "Get ready. First: Pushups"), "Paused", "Go", "Workout complete" + success vibration. No voice on "Ended early".
- **A7** — Cues follow the phone's media volume; vibration follows the phone's vibration settings. No in-app mute this sprint (Q13).
- **A8** — Rest steps shown and announced only by duration and next exercise; rest origin (after set / between rounds) is shown in small text as in the preview.

### User decisions (2026-12-05)

The user accepted every recommendation: **Q1–Q13 = (a)**. So: prefill from targets and the previous set in this workout (last session in Sprint 4); target first; logs in memory only, editable on the summary; 5 s skippable "Get ready"; the next step starts at "Done" and the log sheet opens over it; untouched sets logged with prefilled values, skipped steps as "Skipped"; Back = previous within 3 s, else restart; start from the Workout tab only; "End workout?" → summary marked "Ended early"; RPE 1–10 in 0.5 steps, optional; duck music during cues; English voice with beeps/vibration fallback; no cue switches until Sprint 6. PO assumptions A1–A8 stand.

### Architect rulings (Phase 1, 2026-12-05)

Rationale in ADR-006 (Proposed); exact signatures in the stub files under "Interfaces".

- **T1** — One immutable `EngineState` (phase union, `StepRun { stepIndex, startedAt, pausedFor }`, `observedAt`, command log, completions, paused total); a timed step ends at `startedAt + duration + pausedFor`. State pattern = `PHASE_STATES: Record<PhaseName, PhaseState>` (the three running phases share one State). `TimerEngine` (built by `createTimerEngine(registry)`): `apply(state, command, now): Result<Transition, CommandNotAllowedError>` (advances to `now` first), `advanceTo(state, now): Transition`, `replay`, `allowedCommands`, `timing`, `progress`; `Transition = { state, events }`. ADR-006 §1–2.
- **T2** — `WorkoutSession` = application object per workout, created by `StartWorkout` (which holds the one active session, A2), owned by the player view model, disposed with the screen. Presentation subscribes with `useSyncExternalStore(session.subscribe, session.snapshot)`. **No Zustand** (not installed). `Ticker.start(onTick): Unsubscribe`, `DISPLAY_TICK_INTERVAL` = 250 ms. The summary is rendered by the player route when `snapshot.record` is set. ADR-006 §3.
- **T3** — `StepKindStrategy { kind, runningPhase, completesOnDone, emitsCountdownTicks, needsSetLog, isPlayedStep }` in a `StepKindRegistry`; durations are step data (`EngineStep.duration`, `null` = waits for Done). Engine generic over `S extends EngineStep`, so a test registers a fake `amrap` kind. Voice and label wording live in text tables keyed by kind (application `cue-texts.ts`, presentation `player-texts.ts`). ADR-006 §4.
- **T4** — Bus in `workout/application`, created per session; carries `SessionEvent` = domain events + session lifecycle events. Decorators `withErrorIsolation(subscriber, logger)` and `withStaleEventFilter(subscriber, STALE_CUE_THRESHOLD)` wrap every cue subscriber at the composition root. Not in `shared` (one user; Sprint 5 adds a mediator for module events). ADR-006 §5.
- **T5** — Beeps: two WAVs generated in-repo by a tested script (`tooling/sounds/`, own licence; coverage glob added to the policy like `tooling/exercise-db`), preloaded in `AudioCuePlayer.prepare()`; audio mode `duckOthers`, no background playback; **expo-audio config plugin not added** (would add `RECORD_AUDIO`). Speech: `en-US`, stop-then-speak, `isAvailable()` via `getAvailableVoicesAsync()`. Packages installed (see ADR-006 §6); all four in Expo Go. In Jest, `expo-audio` needs `test/support/in-memory-expo-audio.ts` (automock throws on import).
- **T6** — Lag ≤ one tick (250 ms); `STALE_CUE_THRESHOLD` = 1 s. Confirmed: no events are produced while backgrounded (ticker stopped), so the catch-up events on return are stale and dropped by the same filter; no second mechanism.
- **T7** — `SetLog` per `workout/domain/set-log.ts` (PLAN §3 names: `blockPath`, `rounds`, `setNumber`, `duration`, `restTaken`, `completedAt`; canonical kg/m). Prefill = Chain of Responsibility of `PrefillStrategy` (`TargetPrefill` → `PreviousSetPrefill`), bound to `PrefillChainToken`; Sprint 4 appends `LastSessionPrefill` there. Units only in presentation via `useUnitPreferences` (`@modules/settings`).
- **T8** — `GetWorkoutPlan(routineId): Promise<Result<WorkoutPlan, GetWorkoutPlanError>>` in `routines/application/get-workout-plan.ts`; `WorkoutPlan { routine, steps, exercises: Map<ExerciseId, ExerciseReference> }` via `resolveExercises` + `inspectRoutine`. `routines.notReady` is **new** (`RoutineNotReadyError` with `issues`). The player is a stack route, so it uses the S3-02 shared guard: **S3-02 stays**, hook `useLeaveConfirmation` in `src/shared/ui/use-leave-confirmation.ts`.
- **T9** — `AppLifecycle` port in `src/shared/application/app-lifecycle.ts` (`current()`, `subscribe()`, `active` | `background`; Android "inactive" = background), token `shared.AppLifecycle`; adapter `src/shared/infrastructure/app-state/react-native-app-lifecycle.ts`; `FakeAppLifecycle` in `test/fakes`; contract `test/contracts/app-lifecycle.contract.ts`.

### TDD evidence (ui-dev)

Phase 2, part 1 (2026-12-05). Each test file was written first and run red before its code existed.

- **S3-02** `src/shared/ui/use-leave-confirmation.test.tsx` (5 tests: asks with the texts, keep going stays, Android back on the dialog stays, confirm runs `onConfirm` then leaves, no ask when nothing to confirm): seen red (5 failed, hook stub threw "not implemented"), then green (5 passed). The exercise form and the routine editor were switched to the hook under their unchanged tests (`exercise-form*`, `routine-editor*`: 103 passed before and after). Old per-screen handlers and `DiscardDialog` removed; neither touched test file is on the B2-2 list, so no split was needed.
- **Presentational components** (plain view props, no session yet), each test run red with "Cannot find module" first, then green: `step-display.test.tsx` (9), `player-controls.test.tsx` (7; first green run needed two test/implementation fixes: the helper did not await `render`, the Paused banner needed `accessible`), `rpe-chips.test.tsx` (6), `set-log-sheet.test.tsx` (8, covers `SetLogFields`), `workout-summary-view.test.tsx` (6).
- **Phase 2, part 2 (2026-12-23).** Every file below was run red first (module missing, or the placeholder screen), then green:
  - **S3-22** `demo-workout.acceptance.test.tsx` + `test/support/workout-app-harness.tsx` written first. **Red on purpose**: it fails with "Cannot find module '@core/di/workout-registrations'" until core-dev's real session (S3-11/S3-12) and `registerWorkout(container)` (S3-21) land; it also needs the real cue subscribers. The harness expects `registerWorkout(container: Container): Container` in `src/core/di/workout-registrations.ts`, registers `ClockToken`, `LoggerToken`, `GetWorkoutPlanToken` itself, then overrides the five port tokens with the fakes after calling it. It must then be run green and its cue assumptions (spoken texts, 27 short beeps, last haptic `success`) checked against core-dev's cue table.
  - `player-texts.test.ts` (11): 2 red on first run after adding `estimateText`, `setSubtitle`, `announcementText`; the test fixes were data only (90 s reads "1 min 30 s"; the squat exercise must track weight).
  - `use-startable-routines.test.tsx` (3), `workout-screen.test.tsx` (7, replaced the placeholder test: all 7 red against the "Coming soon" screen), `use-started-workout.test.tsx` (9), `use-set-log-form.test.tsx` (6; first run red for the missing module, second run exposed a test bug: `renderHook` is async), `use-workout-player.test.tsx` (12), `player-screen.test.tsx` (24; one test bug: the React Native Jest setup already mocks `AccessibilityInfo`, so `mockClear()` is needed).
  - `use-leave-confirmation.test.tsx`: 2 new tests (ask on demand, stay after confirm) seen red (2 failed), then green (8 passed); the hook gained `leaveAfterConfirm` and `ask` so "End" shows the summary instead of leaving (Q9). Exercise form and routine editor suites unchanged and green (50 passed).
  - Not testable red in Jest: `app-stack.tsx` player options (header off, swipe-back off); Jest does not render the stack header, so a test would pass without the change. Device check (S3-24).
  - **Coverage follow-up (2026-12-23).** Seven behaviour tests closed the per-file presentation gaps, each run red or uncovered first: Back after a deep link goes to the Workout tab (`player-screen.test.tsx`), a failed save shows "This set could not be saved." there, `use-set-log-form.test.tsx` covers the not-tracked message and negative weight/distance, `workout-screen.test.tsx` covers dismissing the confirmation and a nameless ready routine.
  - The unreachable non-ready branch of `durationOf` was removed by typing `StartableRoutines.ready` as `ReadyRoutineListItem[]` (type guard in `use-startable-routines.ts`); no thresholds or ignore comments changed.

### TDD evidence (core-dev)

Phase 2, part 2 (2026-12-23). Each test file was run red ("Cannot find module" or failing assertions) before its code existed.

- **S3-10 leftover** (prefill chain was still a stub): `set-log-prefill.test.ts` (9) red (`TargetPrefill` undefined), then green.
- **S3-11** `create-workout-event-bus`, `stale-events`, `create-workout-session` (contract + 15), `workout-session-logging` (16), `start-workout` (8) red, then green. The StrictMode remount case (start disposed on arrival) was a separate red test before the in-flight wait. A few branch tests (elapsed redraw, invalid-prefill fallback, editing among several logs) were added after green, for coverage.
- **S3-12** `subscriber-decorators` (6), `cue-texts` (10), `cue-subscribers` (5, the A6 table per output) red, then green.
- **S3-13/S3-14** adapter tests with contracts (`interval-ticker`, `expo-audio-cue-player`, `expo-speech-synthesizer`, `expo-haptic-feedback`, `expo-screen-keep-awake`, `cue-sound-assets`) red, then green. The beep generator `tooling/sounds/cue-sounds.test.ts` (8) and the `tooling/sounds` coverage glob tests were also red first.
- **S3-15** `react-native-app-lifecycle` (contract + 3) and `workout-session-lifecycle` (6, including real decorated voice + keep-awake subscribers: no replay, keep-awake re-activated) red, then green.
- **S3-21** `workout-registrations` (5), `composition-root.workout` (3), and `GetWorkoutPlan` in `routines-registrations` (2 new) red, then green.
- **M1 (review must-fix, 2026-12-23)** `cue-call-recorder.test.ts` (`hold`, 3) and the `hold` tests of the audio and keep-awake fakes red (`hold is not a function`); `start-workout.test.ts` "prepares a new start only after the previous disposal has landed" red with calls `prepare, prepare, release` and `activate, activate, release`; the two `onDispose(settled)` tests red (`settled` undefined), then green. Dispose tests moved to `workout-session-disposal.test.ts` under green.

## User actions needed

- ~~Before Phase 2: answer Q1–Q13 below~~ — done 2026-12-05 (all recommendations accepted).
- Before the device checks: update Expo Go on the phone to the version for SDK 58 (an outdated Expo Go failed in Sprint 2); check that an English text-to-speech voice is installed (Android Settings → Text-to-speech).
- At the end of the sprint: run the S3-24 checklist on the phone, and say whether QA may run Stryker (S3-23) and the pending `exercises/domain` run.
- Still open from Sprint 1: the credit links decision (see `BACKLOG.md`).

## Open questions

For the user (each with the PO recommendation):

1. **Q1 — "Prefilled from last session" needs stored logs, which are Sprint 4.** (a) **Recommended:** Sprint 3 prefills from the set's targets and from the previous set of the same exercise in the current workout; "last session" is added in Sprint 4 as one more prefill strategy when sessions are saved (S3-10 is built for it). (b) Pull minimal session saving (sessions + set logs tables, no history screens) into Sprint 3 so last-session prefill works now: makes this sprint noticeably larger and splits the Sprint 4 persistence work.
2. **Q2 — Prefill order when both a target and an earlier set exist.** (a) **Recommended:** target first; the previous set (this workout, later also last session) only fills fields without a target (the plan is the plan; e.g. weight entered once on set 1 is reused on sets 2–4 when the routine has no weight target). (b) What I did last always wins over the target.
3. **Q3 — What happens to the logs this sprint.** (a) **Recommended:** kept in memory, shown and editable on the summary, discarded when the summary is closed or the app is killed; the summary says workouts are saved from the next update. (b) Don't offer logging until Sprint 4 (then the demo has no logging).
4. **Q4 — Pre-start countdown.** (a) **Recommended:** 5 s "Get ready" with 3-2-1 beeps and "First: <exercise>", skippable with Skip. (b) 10 s. (c) None: start immediately.
5. **Q5 — After a rep-based set ("Done").** (a) **Recommended:** the next step (usually the rest) starts at the moment of the tap and the log sheet opens over it, so logging uses rest time. (b) The timer waits on the log sheet until it is saved or closed (rest starts later; logging never feels rushed, but the rest is longer than planned).
6. **Q6 — Untouched and skipped sets.** (a) **Recommended:** a completed set is logged with its prefilled values unless changed; a skipped work step is recorded as "Skipped" with no values. (b) A set is logged only if the user taps Save; skipped steps are not recorded at all.
7. **Q7 — What "Back" does mid-step.** (a) **Recommended:** like a music player: within the first 3 s of a step it goes to the previous step; later it restarts the current step. (b) Always go to the previous step. (c) Always restart the current step (no going back).
8. **Q8 — Where a workout is started.** (a) **Recommended:** the Workout tab lists Ready routines and starts them (no changes to the Sprint 2 editor files). (b) Also a **Start** button in the routine editor / routines list (touches editor files; B2-6 then becomes due).
9. **Q9 — Ending early.** (a) **Recommended:** **End workout** (and Android back) asks "End workout?" and shows the summary marked "Ended early"; no separate "discard" (nothing is saved this sprint anyway). Sprint 4 decides whether early-ended sessions are saved (proposal: yes, marked as ended early). (b) Ending early discards without a summary.
10. **Q10 — RPE scale.** (a) **Recommended:** 1–10 in 0.5 steps, optional, empty by default, never prefilled, offered on every work set; quick chips for 6–10 plus "lower". (b) Whole numbers 1–10 only. (c) RIR (reps in reserve) instead of RPE.
11. **Q11 — Other audio (music) during cues.** (a) **Recommended:** lower the music briefly while a beep or voice cue plays, then restore it. (b) Mix: play cues over the music at full volume. (c) Pause the music during the workout. Behaviour of the TTS engine with music varies by phone; checked on the device (S3-24).
12. **Q12 — Voice language.** (a) **Recommended:** English (`en-US`), matching the English UI; if no English voice is installed, beeps and vibration only, with a one-line hint. (b) Follow the phone's language for the voice (UI texts stay English, so cues would be in a different language than the screen).
13. **Q13 — Sound / voice / vibration on-off in Sprint 3.** (a) **Recommended:** no switches this sprint (Sprint 6 settings); media volume and the phone's vibration settings control them. (b) Pull a single "Voice cues on/off" switch into the player now.

Not a question but a confirmation of `PLAN.md`: **in Sprint 3 there are no cues while the phone is locked or the app is in the background**; on return the timer state is correct (rebuilt from timestamps) but nothing is replayed. Notifications for phase changes arrive in Sprint 4.

For the architect (Phase 1, technical; not for the user):

- **T1 —** Engine state representation (State objects vs a phase → handlers map), reducer and `advanceTo` signatures, how a timed step's end is derived from start instant + paused intervals; how events are returned; where the timeline index and the command log live in the state.
- **T2 —** Where the active session lives between commands (an application-level session object created per workout by a factory from DI; no singleton outside the composition root), how presentation subscribes (a view-model hook over a session `subscribe(snapshot)`, or a Zustand store as one Observer subscriber; PLAN §2 names Zustand for workout state, ADR-005 rejected it for screen-local state); `Ticker` port and its interval constant.
- **T3 —** Step-kind Strategy + Registry shape (ADR-002 §2): which behaviours belong to the strategy (end instant, ticks, log needed, voice text key), and how a test registers an extra kind.
- **T4 —** Event bus placement (`workout/application` vs `shared/application` for later reuse by `WorkoutCompleted` → stats), error-isolating subscriber Decorator with `Logger`.
- **T5 —** Beep assets (generated in-repo or CC0, size, format), preloading, expo-audio audio mode for Q11, expo-speech stop/queue behaviour and voice availability check, first-utterance latency; packages via one `npx expo install`, all working in Expo Go (ADR-002 §6) and the release APK.
- **T6 —** Cue timing: cues are produced when `advanceTo` runs on a tick, so their lag is at most one tick interval; choose the interval and `STALE_CUE_THRESHOLD`; confirm that stale-event dropping covers the return from background without a second mechanism.
- **T7 —** Set log model aligned to PLAN §3 SetLog (blockPath/round, setIndex, restTakenSec, completedAt) so Sprint 4 persists it without reshaping; the prefill chain (Chain of Responsibility / Strategy) and its Sprint 4 extension point; how `workout` gets the unit preference (`@modules/settings`).
- **T8 —** `GetWorkoutPlan` contract in `routines` (DTO shape: snapshot, steps, exercises; error codes) reusing `routine-inspection.ts`; whether `routines.notReady` is a new code; and whether the player's leave confirmation can use the S3-02 shared guard.
- **T9 —** App-state port (`AppLifecycle`: foreground / background events) placement (`shared/application` with an RN `AppState` adapter in `shared/infrastructure`, since Sprint 4 reuses it for notifications) and its fake.
