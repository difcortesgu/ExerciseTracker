# Backlog

Maintained by the product-owner. Requirements come from `PLAN.md`. Stories and acceptance criteria are in `docs/sprints/sprint-N.md`. Under the engineering standards, every TODO in code must have a matching item here.

## In progress

### Sprint 3 — Timer engine & workout player (`docs/sprints/sprint-3.md`)

Planned 2026-12-04; Q1–Q13 answered 2026-12-05. Phases 1–3 done 2026-12-23 (21 of 21 stories pass QA, S3-23 skipped by the user). Waiting for the user review and the S3-24 phone checklist; M1 (design review) being fixed.

| ID | Story | Module | Owner |
|---|---|---|---|
| S3-01 | Explicit module dependency allowlist (carry-over B2-5) | tooling | architect — **in progress** |
| S3-02 | One leave-confirmation guard (carry-over B2-4; the player is the third use) | shared/ui, exercises / routines / workout presentation | ui-dev |
| S3-03 | Workout plan of a ready routine (`GetWorkoutPlan`) | routines/application | core-dev |
| S3-04 | Timeline and step kinds (Strategy + Registry) | workout/domain | core-dev |
| S3-05 | Map the plan 1:1 into the timeline | workout/application | core-dev |
| S3-06 | Timer engine: timestamp-based state machine (State) | workout/domain | core-dev |
| S3-07 | Player commands: pause, resume, skip, back, done, end (Command) | workout/domain | core-dev |
| S3-08 | Position and progress | workout/domain | core-dev |
| S3-09 | Engine events for cues (Observer source) | workout/domain | core-dev |
| S3-10 | Set logs: values, validation, prefill chain | workout/domain | core-dev |
| S3-11 | Workout session use cases and the display ticker | workout/application | core-dev |
| S3-12 | Cue subscribers and ports (Observer + Decorator), keep-awake subscriber | workout/application | core-dev |
| S3-13 | Expo adapters: sound and voice (expo-audio, expo-speech) | workout/infrastructure, core | core-dev |
| S3-14 | Expo adapters: vibration and keep screen awake (expo-haptics, expo-keep-awake) | workout/infrastructure, core | core-dev |
| S3-15 | Background and return in Sprint 3 (rebuild from timestamps, no notifications) | workout/application, infrastructure; shared | core-dev |
| S3-16 | Workout tab: choose a ready routine and start | workout/presentation, app | ui-dev |
| S3-17 | Player screen: countdown, current/next step, counters, progress | workout/presentation | ui-dev |
| S3-18 | Player controls (one-handed), "End workout?" | workout/presentation | ui-dev |
| S3-19 | Quick set logging sheet | workout/presentation | ui-dev |
| S3-20 | Workout summary (in memory this sprint) | workout/presentation | ui-dev |
| S3-21 | Workout DI wiring and thin routes | core, app, workout | core-dev + ui-dev |
| S3-22 | Demo workout acceptance test (Jest, written first; no E2E) | workout, test | ui-dev |
| S3-23 | Stryker on `workout/domain` (ask the user first; optionally the pending `exercises/domain` run) | tooling | qa-engineer — **skipped by the user's decision (2026-12-23); the workout-domain and pending exercises-domain mutation runs move to the backlog items below** |
| S3-24 | Phone checklist (Expo Go and release APK) | tooling (manual) | qa-engineer |
| S3-25 | ADR-006 Workout player | docs | architect |

### Carry-over from Sprint 3 QA (`docs/sprints/sprint-3-qa.md`)
- ~~B3-1 core-dev: add the fast-check engine properties required by S3-06, S3-07 and S3-09~~ **done in Sprint 3 (2026-12-23):** `timer-engine.properties.test.ts`, `timer-engine-commands.properties.test.ts`, `timer-engine-events.properties.test.ts` over `aWorkoutTimeline()`; no engine bug found; S3-06, S3-07, S3-09 now pass in `sprint-3-qa.md`
- B3-2 qa-engineer: Stryker on `src/modules/workout/domain` (S3-23), memory-capped, one worker, score >= 80 %; ask the user first
- B3-3 qa-engineer: Stryker on `src/modules/exercises/domain` (S1-08.11, S2-25.2), still pending; ask the user first
- B3-4 main session: `npx expo install --check` (expo-doctor reports 11 packages behind the SDK 58 patch set)

### Carry-over from the Sprint 3 design review (`docs/sprints/sprint-3-review.md`)
- B3-5 ui-dev: tie `useLeaveConfirmation`'s `ask()` to `leaveAfterConfirm: false` (overloads or a tagged pending leave); today `ask()` + default confirm switches the guard off without leaving; add that test
- **B3-6, B3-8, B3-9, B3-11 moved to Sprint 4 as S4-03, S4-04, S4-02, S4-05.** Original text:
- B3-6 (moved to S4-03) core-dev: move the set-log book (`workout/application/session-set-logs.ts`) to `workout/domain/set-log-book.ts` (100 % + properties); session passes a per-event `fresh` flag instead of the stale rule
- B3-7 ui-dev: one kind-keyed wording table in `workout/presentation/player-texts.ts` (like `cue-texts.ts`) replacing the five kind checks; before any new step kind
- B3-8 (moved to S4-04) core-dev: one `isPlayedStep` / `nextPlayedStep` in `workout/domain/position.ts`, used by `session-snapshot.ts`, `step-readings.ts`, `step-moves.ts`
- B3-9 (moved to S4-02) core-dev: group `workout/application` into `session/`, `cues/`, `ports/` before Sprint 4 adds persistence
- B3-10 ui-dev / core-dev: split `player-screen.test.tsx` (384 lines) by its describe groups; `timer-engine-commands.test.ts` (274) and `create-workout-session.test.ts` (266) when next changed → folded into **B4-8** (2026-12-23)
- B3-11 (moved to S4-05) architect: trim `workout/index.ts` exports to what other modules consume (Sprint 4/5)

### Carry-over from the Sprint 4 design review (`docs/sprints/sprint-4-review.md`)
- ~~B4-1 core-dev (**before the Sprint 4 push**, R1): create the `SessionId` at journal `begin`, store it in the journal header and reuse it for the record (live, resumed, interrupted), so a journal that outlives a successful save never yields a second history entry; red test: `SaveInterruptedWorkout` twice with a failing `clear` stores one session~~ **done 2026-12-24:** 53fd6f5
- ~~B4-2 core-dev + ui-dev (**before the Sprint 4 push**, R2): `StartWorkout` / `StartQuickWorkout` refuse with `workout.unfinishedWorkout` while a journal exists (no silent overwrite by `JournalStore.begin`); the Workout tab shows the resume prompt instead~~ **done 2026-12-24:** 83fda2b, 9eb1d5d
- B4-3 core-dev (R3): one set-log decoding for the journal codec and the history row mapper (generic decoders to `shared/infrastructure/db/stored-decoding.ts`, a workout domain smart constructor for origins and values); split `journal-codec.ts` (483 lines) and shrink `session-row-mapper.ts` (309)
- B4-4 core-dev (R4): `logSet` / `editSet` refuse after finish (`workout.finished`), remove `withSetLogs`; update the docs of `WorkoutSession` and the quick test that pins summary edits
- ~~B4-5 core-dev + qa-engineer (R5): schedule lock-screen notifications in parallel (`Promise.all`) with an adapter test; the phone trial checks that the last notification of a long routine arrives~~ **done 2026-12-24 (code):** 046cf1c; the phone trial check stays in S4-23
- B4-6 core-dev + ui-dev (R6): quick workout journal failures surface as the `progressNotSaved` notice
- B4-7 core-dev (R7): one `setLogRulesOf`, reuse `recordAll` in `SaveInterruptedWorkout`, `readBackgroundCues` reused by the session's lock-screen cues, `chosenLockScreenCues` in settings domain, `nextAdHocPosition` in workout domain, `truncateToWholeSeconds` in `shared/domain/duration.ts`
- B4-8 ui-dev / core-dev (R8, includes B3-10): split files over 250 lines when next touched (`player-screen.test.tsx` 429, `resume-workout.test.ts` 319, `session-detail-screen.test.tsx` 301, `journal-codec.test.ts` 277, `set-log-prefill.test.ts` 273, `session-repository.contract.ts` 271, `create-quick-workout-session.test.ts` 257, `set-log.ts` 253; from B3-10: `timer-engine-commands.test.ts`)
- B4-9 core-dev (R9): move `newSessionId` out of `session-snapshot.ts` (and fix the misplaced `recordOf` TSDoc), rename the `writes` helper in `history-registrations.ts`, drop the cast in `quick-workout-support.test.tsx:140`, `groupsOf` to `history/domain` when stats reuses it

### Carry-over from Sprint 4 QA (`docs/sprints/sprint-4-qa.md`)
- B4-10 ui-dev: the quick-workout summary shows "Paused time 0 s" (a quick workout has no pauses); hide the row for quick workouts (cosmetic)

## Done

### Sprint 4 — Background, sessions & history (`docs/sprints/sprint-4.md`)

Planned 2026-12-23; Q1–Q10 answered 2026-12-23 (Q4 changed to an opt-in Settings toggle). **Done pending phone checklist (2026-12-23):** all stories implemented; gates green (tsc, lint, format, 405 suites / 4082 tests with per-layer thresholds met); QA 52 AC pass, 0 defects (`docs/sprints/sprint-4-qa.md`); Stryker skipped by the user (B3-2/B3-3 stay open); design review in `docs/sprints/sprint-4-review.md` (R1, R2 to fix before the push). Waiting for the S4-23 phone checklist and the ADR-002 §7 timing trial; ADR-007 stays Proposed until the trial passes. Still open: B4-1 to B4-10 below.

| ID | Story | Module | Owner |
|---|---|---|---|
| S4-01 | ADR-007: sessions, history, journal, background notifications; ports | docs, workout, history | architect |
| S4-02 | Group `workout/application` into `session/`, `cues/`, `ports/` (B3-9) | workout/application | core-dev |
| S4-03 | Set-log book moves to the domain (B3-6) | workout/domain, application | core-dev |
| S4-04 | One `isPlayedStep` / `nextPlayedStep` (B3-8) | workout/domain | core-dev |
| S4-05 | Trim `workout/index.ts` exports (B3-11) | workout | architect |
| S4-06 | Session record (domain) | workout/domain | core-dev |
| S4-07 | Session repository: SQLite adapter and migration | history | core-dev |
| S4-08 | Save a finished or early-ended workout | workout/application | core-dev |
| S4-09 | Journal and resume after the process was killed | workout | core-dev |
| S4-10 | Prefill from the last session (`LastSessionPrefill`) | workout | core-dev |
| S4-11 | Notification planner (pure) | workout | core-dev |
| S4-12 | Expo notification adapter and permission | workout/infrastructure, core | core-dev |
| S4-13 | Background and return with notifications | workout/application | core-dev |
| S4-13b | Lock-screen cues setting (opt-in, off by default; permission asked here) | settings (all layers) | core-dev + ui-dev |
| S4-14 | History use cases (list, get, update/delete log, delete session) | history/application | core-dev |
| S4-15 | Quick workout (no routine) | workout | core-dev |
| S4-16 | History tab and list | history/presentation, app | ui-dev |
| S4-17 | Session detail with edit and delete | history/presentation | ui-dev |
| S4-18 | Quick workout screen | workout/presentation | ui-dev |
| S4-19 | Resume prompt and background-cue messaging | workout/presentation, app | ui-dev |
| S4-20 | Summary shows a saved session | workout/presentation | ui-dev |
| S4-21 | History and workout DI wiring, thin routes | core, app | core-dev + ui-dev |
| S4-22 | Demo acceptance test (Jest, no E2E) | test | ui-dev |
| S4-23 | QA and phone checklist (incl. ADR-002 §7 timing trial) | tooling (manual) | qa-engineer |
| S4-24 | ADR-007 as built, ADR-002 trial result | docs | architect |

### Sprint 2 — Routine builder (`docs/sprints/sprint-2.md`)

Done and closed on 2026-12-04 (commit `2da8c32`, release Build 6; gates green: tsc, lint, format, 282 suites / 2985 tests with per-layer thresholds met; Stryker `routines/domain` 91.92 %, logic survivors killed; the user ran the S2-26 phone checklist and reported everything working; ADR-005 Accepted). Still open, see "Carry-over from the Sprint 2 design review": B2-1 to B2-6 and the `exercises/domain` Stryker run.

| ID | Story | Module | Owner |
|---|---|---|---|
| S2-01 | Decide where flattening lives, shared by the preview and the Sprint 3 timer (from Sprint 0 carry-over) | docs, routines / workout | architect |
| S2-02 | `FakeOfflineImages`: estimate failure and pending controls (Sprint 1 carry-over) | test, exercises/presentation | core-dev |
| S2-03 | One `removeFileQuietly` for the exercises file adapters (Sprint 1 carry-over) | exercises/infrastructure | core-dev |
| S2-04 | New nodes with sensible defaults (Factory) | routines/domain | core-dev |
| S2-05 | Immutable tree edits: add, update, remove, move | routines/domain | core-dev |
| S2-06 | Flatten a routine into the step list | routines/domain (per S2-01) | core-dev |
| S2-07 | Estimate the total duration (Q1) | routines/domain | core-dev |
| S2-08 | Templates: Tabata, EMOM, superset, pyramid (Factory + registry) | routines/domain | core-dev |
| S2-09 | Duplicate a routine (deep copy, new ids, "(copy)" name) | routines/domain | core-dev |
| S2-10 | Routine repository, contract suite and migration | routines/application, infrastructure; shared/infrastructure | core-dev |
| S2-11 | Routine use cases: create, save, get, list, duplicate, delete | routines/application | core-dev |
| S2-12 | Exercises for routines: picking and resolving references (incl. archived) | routines, exercises (public API) | core-dev |
| S2-13 | Routine readiness (draft vs ready) and preview use case | routines/application | core-dev |
| S2-14 | Preferred units kg/lb, metric/imperial (Q5) | settings (all layers) | core-dev + ui-dev |
| S2-15 | Shared inputs: duration, weight, distance, whole numbers | shared/ui | ui-dev |
| S2-16 | Routines tab: list, status, new, duplicate, delete | routines/presentation, app | ui-dev |
| S2-17 | Routine editor: name, notes, save, discard, problems | routines/presentation, app | ui-dev |
| S2-18 | Nested block editor: add, edit blocks, collapse | routines/presentation | ui-dev |
| S2-19 | Reorder and move nodes: drag-and-drop + Move up/down/"Move to…" buttons (Q4) | routines/presentation | ui-dev |
| S2-20 | Exercise step editor: mode, sets, targets, rest | routines/presentation | ui-dev |
| S2-21 | Exercise picker | routines/presentation (or exercises component, T3) | ui-dev |
| S2-22 | Insert a template | routines/presentation | ui-dev |
| S2-23 | Live preview (total + step list) | routines/presentation | ui-dev |
| S2-24 | Demo routine acceptance test (Jest, written first; no E2E) | routines, test | ui-dev |
| S2-25 | Stryker on `routines/domain` (ask the user first; optionally the pending `exercises/domain` run) | tooling | main session + core-dev — **done 2026-12-04: 91.92 %, logic survivors killed (96.95 % on changed files); `exercises/domain` run still pending the user** |
| S2-26 | Phone checklist (Expo Go and release APK) | tooling (manual) | qa-engineer — **done: run by the user on Build 6, 2026-12-04** |
| S2-27 | ADR-005 Routine builder | docs | architect — **Accepted 2026-12-04** |

### Sprint 1 — Exercise library (`docs/sprints/sprint-1.md`)

Done and closed out on 2026-11-17 (commits `ab32afa`, `a7d3efc`; gates green: tsc, lint, 2184 tests with per-layer thresholds met). The user answered Q1–Q6 on 2026-11-16. S1-25 (Maestro) dropped by the user on 2026-11-17. Still open, see "Carry-over from Sprint 1": Stryker on `exercises/domain` (S1-08.11), the phone checklist S1-26 (incl. S05-14) and then ADR-004 → Accepted, the credit links decision.

| ID | Story | Module | Owner |
|---|---|---|---|
| S1-01 | Normalise `-0` in unit value objects (Sprint 0 Q-1) | shared/domain | core-dev |
| S1-02 | Logger contract, or a documented exception (Sprint 0 Q-3) | test/contracts, shared | architect |
| S1-03 | Split `boundaries.test.ts` by concern | tooling | architect |
| S1-04 | First module schema; migrations from the drizzle-kit bundle | exercises/infrastructure, shared/infrastructure | core-dev |
| S1-05 | Tab bar icons | core/presentation | ui-dev |
| S1-06 | Shared `Button` in the design system (B05-1) | shared/ui, updates/presentation | ui-dev |
| S1-07 | `ErrorState` announces itself when shown inline | shared/ui | ui-dev |
| S1-08 | Exercise entity and validation rules | exercises/domain | core-dev |
| S1-09 | Search, filter and sort (case/accent-insensitive, combinable) | exercises/domain or application | core-dev |
| S1-10 | Default tracked metrics for built-in exercises | exercises/domain | core-dev |
| S1-11 | Pin, convert and bundle the free-exercise-db dataset (licence check) | tooling, assets | architect |
| S1-12 | Idempotent, versioned seeding (never touches custom exercises) | exercises/application, infrastructure | core-dev |
| S1-13 | Seed at startup without blocking it; failure + retry | exercises/application, core | core-dev + ui-dev |
| S1-14 | Exercise repository (ports, SQLite adapter, contract suite) | exercises/application, infrastructure | core-dev |
| S1-15 | Browse and find exercises (use cases) | exercises/application | core-dev |
| S1-16 | Exercise library screen: list, search, filters, states | exercises/presentation, app | ui-dev |
| S1-17 | Exercise detail with image gallery (root layout becomes a `Stack`) | exercises/presentation, app, core | ui-dev |
| S1-18 | Built-in images: fetched once, cached, defined offline behaviour | exercises (application, infrastructure, presentation) | core-dev + ui-dev |
| S1-19 | Create a custom exercise | exercises (all layers), app | core-dev + ui-dev |
| S1-20 | Edit a custom exercise | exercises (all layers) | core-dev + ui-dev |
| S1-21 | Delete a custom exercise (archive, Q1) | exercises (all layers) | core-dev + ui-dev |
| S1-22 | Custom photos from camera or gallery, owned by the app | exercises (all layers) | core-dev + ui-dev |
| S1-23 | Duplicate a built-in exercise as custom (Q2) | exercises/application, presentation | core-dev + ui-dev |
| S1-24 | Data attribution in Settings | settings/presentation | ui-dev |
| S1-25 | ~~Maestro flow for the demo journey~~ — **dropped 2026-11-17** (no automated E2E; manual phone checklist instead) | — | — |
| S1-26 | On-device verification (Expo Go and release APK, update from 0.5), incl. pending S05-14 | tooling (manual) | qa-engineer — **checklist written; run by the user still pending** |
| S1-27 | ADR-004 Exercise library | docs | architect — **Proposed until S1-26 has been run** |
| S1-28 | Download all built-in images for offline use (user-triggered, Q4) | exercises (application, infrastructure, presentation), settings/presentation | core-dev + ui-dev |
| S1-29 | User-defined categories, muscles and equipment (Q5) | exercises (all layers) | core-dev + ui-dev |

### Sprint 0.5 — Continuous delivery & self-update (`docs/sprints/sprint-0.5.md`)

Done and committed (commit `2555c38`, follow-ups `d85ed08` Node 26 toolchain and `b5b9eff` release key alias docs). The feature lives in the module `src/modules/updates/` (architect answer A1; it is no longer a placeholder name). The first real GitHub release run succeeded (user, 2026-11-16: a release APK was published). Still open: the on-device verification S05-14 (sprint-0.5 checklist steps 2–8), folded into Sprint 1 story S1-26; the assumed answers Q1–Q6 of Sprint 0.5 await user confirmation.

| ID | Story | Module | Owner |
|---|---|---|---|
| S05-01 | Monotonically increasing build number (= Android versionCode) | tooling | architect |
| S05-02 | Signed release APK built in CI (Gradle, 4 secrets, fingerprint check) | tooling | architect |
| S05-03 | Publish a GitHub Release on every push to `main`, only after all gates pass | tooling | architect |
| S05-04 | Every release installs over the previous one | tooling | architect |
| S05-05 | Update decision: offer only a strictly newer build; release parsing | updates/domain | core-dev |
| S05-06 | Check for an update at startup; never blocks, inactive in Expo Go | updates/application | core-dev |
| S05-07 | GitHub latest-release adapter (timeouts, rate limit, malformed data) | updates/infrastructure | core-dev |
| S05-08 | Startup update prompt "Build N available – Update / Later" | updates/presentation, core | ui-dev |
| S05-09 | Download with progress, cancel, error and retry | updates (all layers) | core-dev + ui-dev |
| S05-10 | Hand the APK to Android's system installer (user confirms) | updates (all layers) | core-dev + ui-dev |
| S05-11 | Show the installed build in Settings | settings/presentation, updates | ui-dev |
| S05-12 | README: install, update, secrets, keystore loss | docs | architect |
| S05-13 | ADR-003 Release builds and self-update | docs | architect |
| S05-14 | On-device update verification | tooling (manual) | qa-engineer — **pending, folded into S1-26** |

### Sprint 0 — Foundations (`docs/sprints/sprint-0.md`)

Done per the main session (2026-11-13). Device checks still open from the Sprint 0 QA report are tracked under "Carry-over from Sprint 0" (Maestro run).

| ID | Story | Module | Owner |
|---|---|---|---|
| S0-01 | Expo + TypeScript project and git repository | tooling | architect |
| S0-02 | TypeScript strict + `noUncheckedIndexedAccess` | tooling | architect |
| S0-03 | ESLint + Prettier with code-quality rules | tooling | architect |
| S0-04 | Jest + RNTL + fast-check | tooling | architect |
| S0-05 | Per-layer coverage thresholds | tooling | architect |
| S0-06 | Clean Architecture folder skeleton + path aliases (`test/fakes`, `test/builders`) | core / shared / modules | architect |
| S0-07 | Boundary enforcement (layers, modules, cycles, test imports) | tooling | architect |
| S0-08 | `Result` type | shared/domain | core-dev |
| S0-09 | Base domain error | shared/domain | core-dev |
| S0-10 | Branded IDs | shared/domain | core-dev |
| S0-11 | `Weight` value object | shared/domain | core-dev |
| S0-12 | `Duration` value object | shared/domain | core-dev |
| S0-13 | `Distance` value object | shared/domain | core-dev |
| S0-14 | `Clock` / `IdGenerator` ports, system adapters, fakes | shared/application, shared/infrastructure | core-dev |
| S0-15 | DI container (composition root) | core | core-dev |
| S0-16 | React binding for the container | core | ui-dev |
| S0-17 | App bootstrap (open DB, migrate, loading/error states) | core, app | core-dev + ui-dev |
| S0-18 | SQLite + Drizzle database client | shared/infrastructure | core-dev |
| S0-19 | Migration runner | shared/infrastructure | core-dev |
| S0-20 | Repository contract-test harness | test, shared/infrastructure | core-dev (qa review) |
| S0-21 | Routine tree types (Composite) + builders | routines/domain | core-dev |
| S0-22 | Routine tree validation | routines/domain | core-dev |
| S0-23 | expo-router 5-tab skeleton | app, presentation, shared/ui | ui-dev |
| S0-24 | Stryker mutation testing on domain | tooling | qa-engineer |
| S0-25 | Maestro smoke flow | tooling (e2e) | qa-engineer |
| S0-26 | ADR-001 Architecture | docs | architect |
| S0-27 | ADR-002 Timer strategy | docs | architect |
| S0-28 | GitHub Actions CI | tooling | architect |

## Todo (epics, broken into stories at sprint planning)

### Carry-over from Sprint 0 design review
Folded into Sprint 1 (2026-11-16): tab icons → S1-05; `ErrorState` live region → S1-07; split `boundaries.test.ts` → S1-03; `APP_MIGRATIONS` from the drizzle-kit bundle → S1-04; Q-1 `-0` normalisation → S1-01; Q-3 Logger contract → S1-02; Maestro device run / `testID` (Q-5) → S1-25.
- ~~architect: decide where `flatten` lives / how `workout` reads the routine tree (options in ADR-001, preference in ADR-002)~~ → **resolved by S2-01** (2026-11-22): `flattenRoutine(ValidatedRoutine): StepList` in `routines/domain`, published through the routines API; `workout` maps the step list 1:1 in Sprint 3 (ADR-005 §1–2)

### Carry-over from Sprint 0.5
- done (2026-11-16): first real release run on GitHub succeeded, a release APK was published
- user (qa-engineer checklist): on-device verification S05-14 (sprint-0.5 checklist steps 2–8) → folded into S1-26
- user: confirm or override the assumed answers Q1–Q6 in `docs/sprints/sprint-0.5.md`
- done (2026-11-16, architect, Sprint 1 Phase 1): ADR-003 status records the successful first real release run (it was already Accepted; S05-14 still pending)
- B05-1 promote `PromptButton` to `shared/ui` `Button` → folded into Sprint 1 as S1-06
- B05-2 architect: measure the size of the reanimated/worklets native code in the APK; consider an autolinking exclude only after a device check
- B05-3 core-dev: split `src/modules/updates/infrastructure/github-release-source.test.ts` (292 lines) by behaviour group, next time it changes
- B05-4 done: `BACKLOG.md` no longer calls `updates` a placeholder (2026-11-16)

### Carry-over from Sprint 1 (`docs/sprints/sprint-1.md`, "Close-out")
- qa-engineer: Stryker on `src/modules/exercises/domain` (S1-08.11), memory-capped, one worker; ask the user before running (offered again in Sprint 2 as part of S2-25)
- user: phone checklist S1-26 (incl. S05-14 steps 2–8); then ADR-004 → Accepted
- core-dev: FakeOfflineImages controls for estimate failure/pending → Sprint 2 S2-02; deduplicate `removeFileQuietly` → Sprint 2 S2-03
- user decision: tappable credit links (needs a `UrlOpener` port) or plain text

### Carry-over from the Sprint 2 design review (`docs/sprints/sprint-2.md`, "Architect design review (close-out)")
- B2-1 ui-dev: routine editor rows re-render on every edit (row context rebuilt per render, rows not memoised; ADR-005 §10 corrected). If the S2-26 large-routine step shows lag: stable actions context + `memo` row by node identity
- B2-2 core-dev / ui-dev: split test files above 250 lines by behaviour group when next changed: `routine-edits.test.ts`, `use-routine-editor.test.tsx`, `test/support/routine-app-harness.tsx`, `routine-editor-screen.test.tsx`, `test/builders/routine-dtos.builder.ts`, `routine-editor-steps.test.tsx`, `routine-editor-blocks.test.tsx`, `routine-moves.test.ts`
- B2-3 core-dev: batch reader method for `GetExerciseReferences` (one query instead of one `findById` per id), only if the routines list takes > 300 ms on the phone
- B2-4 ui-dev: shared `useUnsavedChangesGuard` in `shared/ui` when a third form needs "Discard changes?" (now in the exercise form and the routine editor) → **Sprint 3 S3-02** (the player's "End workout?" is the third use)
- B2-5 architect: explicit module dependency allowlist in `tooling/eslint/boundary-policies.js` (+ boundary tests) before Sprint 3 adds `workout → routines` → **Sprint 3 S3-01, in progress**
- B2-6 ui-dev: move the dialog state of `routine-editor-view.tsx` into a `useEditorDialogs` view model when the editor next grows
- ~~B2-7 main session: Phase 2 records with TDD evidence~~ → closed 2026-12-04: the evidence was lost with an earlier session's context and is not reconstructed (sprint file, Close-out); the QA part was done on 2026-12-04.

### E1 — Sprint 1: Exercise library (modules: exercises)
Done: stories S1-01 to S1-29; see "Done" and `docs/sprints/sprint-1.md`.

### E2 — Sprint 2: Routine builder (modules: routines, settings)
Done: stories S2-01 to S2-27; see "Done" and `docs/sprints/sprint-2.md`.

### E3 — Sprint 3: Timer engine & workout player (modules: workout, routines)
Broken into stories S3-01 to S3-25; see "In progress" and `docs/sprints/sprint-3.md` (open questions Q1–Q13 for the user). Flattening already exists (`flattenRoutine`, ADR-005); Sprint 3 maps its step list 1:1. "Prefilled from last session" depends on stored logs (Sprint 4): see Q1 there.

### E4 — Sprint 4: Background, sessions & history (modules: workout, history)
- Background/lock screen: scheduled notifications per phase, rebuild state when the app returns
- Sessions saved with all set logs, actual work/rest times
- History list + session detail; edit/delete past logs; free-form "quick workout"
- From Sprint 3 (if Q1 = a): prefill set logs from the last session (one more strategy in the S3-10 prefill chain); persist and replay the S3-07 command log so a killed app can resume; whether early-ended workouts are saved (Sprint 3 Q9)
- Demo: lock the phone during rest, get a notification + vibration; see the session in history

### E5 — Sprint 5: Statistics & progress (modules: stats, body)
- Per-exercise charts: max weight, est. 1RM, volume, reps, duration, distance over time
- Personal records + PR badges during workouts
- Weekly/monthly summaries, calendar heatmap
- Body measurements: log + trend charts
- Demo: progress graphs from seeded sample data and your own sessions

### E6 — Sprint 6: Polish & release prep (modules: settings, backup, all)
- Settings: kg/lb, sound/voice/vibration toggles, default rest times, theme (dark mode). The kg/lb + distance units preference is built in Sprint 2 (S2-14, user decision Q5 on 2026-11-22), so only the rest remains
- JSON export/import backup (including custom images and routines)
- architect (from ADR-004): exclude `exercise-images/` (≈ 99 MB after a full image download) from Android Auto Backup, or disable Auto Backup in favour of the JSON backup — above 25 MB Android stops backing up the app entirely
- Performance pass, accessibility, empty states, QA regression
- Optional: development build / APK if background timing needs a foreground service
- Demo: installable build, backup + restore

## Deferred

- ~~**CD via EAS** (EAS Update to Expo Go / EAS Build)~~: **superseded on 2026-11-13.** The user chose continuous delivery without EAS or an Expo account: GitHub Actions builds a signed APK with Gradle and publishes it as a GitHub Release, and the app updates itself. Planned as Sprint 0.5 (`docs/sprints/sprint-0.5.md`). No `EXPO_TOKEN` is needed.
- **Over-the-air JS updates (EAS Update) and Play Store distribution:** not requested; would need an Expo account / Play Console. Revisit only if the user asks.
- **More update triggers** (check on resume, scheduled check, manual "Check for updates" in Settings): out of scope for Sprint 0.5 (open question Q3 there).
- **Remembering "Later" / skipping a build / mandatory updates:** out of scope for Sprint 0.5; "Later" applies to the current launch only.
- **Exercise library extras** (out of scope for Sprint 1, see `docs/sprints/sprint-1.md`): restoring deleted exercises / undo; managing own vocabulary values (rename, merge, delete your own categories/muscles/equipment; Sprint 1 decision Q5); multiple equipment per exercise; more filters (level, force, custom only), favourites, sorting options; photo reordering and a full-screen image viewer; automatic/scheduled image downloads, Wi-Fi-only setting, clearing the image cache from the app (Sprint 1 decision Q4: bulk download is user-triggered only). Revisit if the user asks.
- **Routine builder extras** (out of scope for Sprint 2, see `docs/sprints/sprint-2.md`): undo/redo in the editor, duplicating a single block or step, copy/paste between routines; own templates / save a block as a template, re-editing template parameters after insertion (decision Q3); new step kinds (AMRAP, "rest the remainder of the minute" EMOM); creating an exercise from inside the picker; folders, tags, favourites, sorting and search in the routines list; RPE targets; configurable defaults (seconds per rep, default rest) until Sprint 6. Revisit if the user asks.
