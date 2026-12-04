# Sprint 2 — Routine builder

**Status:** **Done — closed on 2026-12-04** (see "Close-out" at the end). Commit `2da8c32`, release APK **Build 6**; the user ran the S2-26 phone checklist and reported everything working. Gates green: tsc, lint, format check, 282 suites / 2985 tests with every per-layer threshold met; Stryker on `routines/domain` 91.92 % (96.95 % on the files changed after the survivors were killed); ADR-005 **Accepted**. Carry-overs: B2-1 to B2-6 and the `exercises/domain` Stryker run in `BACKLOG.md`.
**Source:** `PLAN.md` §1 (Routines, Steps rows), §3 "Core data model" (Routine / Block / ExerciseStep / RestStep, drafts, units), §5 "Sprint 2"; `BACKLOG.md` epic E2, "Carry-over from Sprint 0 design review" (where `flatten` lives) and "Carry-over from Sprint 1"; ADR-001, ADR-002 §2 (flattening rules), ADR-004 §6 (archived exercises, `ExerciseId` references); rules in `docs/ENGINEERING_STANDARDS.md`. Started by the user on 2026-11-17 ("Sprint 2").

## Sprint goal

The Routines tab becomes a real **routine builder**. The user can create, edit, duplicate and delete routines made of **nested blocks** of exercises (picked from the Sprint 1 library) and rests, each block repeating N times. Each exercise is **timed or rep-based** with **per-set targets** (reps, weight, duration, distance, depending on what the exercise tracks) and **rest after each set**; blocks have **rest between rounds**. Ready-made **templates** (Tabata, EMOM, superset, pyramid) insert common structures in one step. A **live preview** shows the estimated total duration and the flattened step list exactly as the Sprint 3 timer will play it. Incomplete routines can be saved as **drafts**; a routine is **ready** only when it passes validation. Everything is stored locally and survives restarts and app updates.

This sprint builds on the Sprint 0 routine tree (S0-21 Composite types and builders, S0-22 `validateRoutine`); it does not re-specify them.

## Sprint demo criteria

1. In Expo Go on Android, open the **Routines** tab (empty state), tap **New routine**, name it "Demo circuit".
2. Add a **block** with **3 rounds** and **90 s rest between rounds**. Inside it add: **Pushups**, timed, **40 s**; a **rest of 20 s**; **Squats** (a built-in "Bodyweight Squat" or any squat), reps, **12 reps**. Exercises are picked from the library with search.
3. The **preview** shows a total of **about 7 min 48 s** (6 min 0 s timed + 1 min 48 s estimated for 3 rep-based sets, per decision Q1) and **11 steps** in order: Pushups 40 s · Rest 20 s · Squats 12 reps · Rest 90 s (between rounds) · … · Squats 12 reps, each with "Round n/3". The routine shows as **Ready**.
4. Save, close the app completely, reopen: the routine is in the list with the same structure and the same preview.
5. **Duplicate** it, then **reorder** in the copy (drag the rest above Pushups with its drag handle, then move it back with **Move down**), **collapse** the block, change a target, insert a **Tabata** template with one exercise; the preview updates while editing. **Delete** the copy (with confirmation); the original is unchanged.
6. Create a routine with an empty block and save it: it is listed as **Draft** with its problems; opening it highlights them.
7. The same works in the **release APK** from the Sprint 0.5 pipeline, updated in-app from the Sprint 1 build without losing exercises or routines.

Also shown at the review:
- `npx tsc --noEmit`, `npm run lint`, `npm test -- --coverage` results (real output); Stryker on `routines/domain` if the user allows the run (S2-25);
- ADR-005 (S2-27), including the architect's decision on where flattening lives (S2-01).

## Conventions used in this file

- **Module** says where the story lives: `routines` (new code in all four layers), `exercises` (public API only, plus the carried-over cleanups), `settings`, `shared`, `core`, `tooling`, `docs`. Layer in brackets.
- **Owner** is the agent that implements the story. Two owners means core-dev does domain/application/infrastructure and ui-dev does presentation, on separate files.
- Each acceptance criterion (AC) is written as Given/When/Then so it can become a test **before** implementation (outside-in: use-case or screen test first, then unit tests). ACs marked **(device)** cannot run in Jest and go into the manual phone checklist (S2-26). There are no automated end-to-end tests (user decision 2026-11-17).
- **Node** = a block, an exercise step or a rest step (Composite, S0-21). **Root** = the routine's top-level block; the editor shows its children as the routine's top level.
- **Draft** = a saved routine that fails `validateRoutine` (or references an unknown exercise, S2-13). **Ready** = passes. Saving never requires Ready (PLAN §3).
- **Step list** = the flattened, linear list of steps (ADR-002 §2): repeats expanded, nesting resolved, rests explicit (`restAfter` of each set, `restBetweenRounds` between rounds, standalone rests), no rest after the last round of a block or after the last step of the routine. The preview and the Sprint 3 timer use **the same** flattening code (S2-01, DRY).
- **Tracked metrics** are the exercise's `weight`, `reps`, `time`, `distance`, `rpe` (Sprint 1). Target fields map as: `reps` → reps target, `weight` → weight target, `time` → duration target, `distance` → distance target; `rpe` has no target in Sprint 2.
- Durations are whole seconds, entered and shown as `m:ss` (e.g. `1:30`), shown in prose as "1 min 30 s". Weights and distances are stored canonically at full precision (`Weight` in kg, `Distance` in m, Sprint 0) and entered/shown in the user's preferred unit (Q5).
- Names of ports, tables, files and DI tokens are architect decisions unless an AC states them. Error codes in ACs (`routines.notFound`, `templates.invalidParameters`, …) are proposals; the architect fixes the final list.
- Every named default (work duration, rest duration, rounds, seconds per rep, …) is a **named constant** in the domain, never a literal in the UI.
- "The reference phone" is the user's Android phone used for S1-26.

---

## Stories

### A. Carry-over and architecture

#### S2-01 — Decide where flattening lives, so the preview and the Sprint 3 timer share it
**Module:** docs, routines / workout (architecture) · **Owner:** architect
Pulled forward from "Carry-over from Sprint 0 design review" (planned for Sprint 3 in ADR-001 §2 and ADR-002 §2), because the Sprint 2 preview needs the step list now.
- **Given** ADR-002 §2's two options (flatten next to the Composite in `routines` and publish a plain `WorkoutPlan` DTO through a routines use case, or `workout` maps the routines public DTO into its own tree), **When** Phase 1 ends, **Then** the architect has chosen one, recorded it in ADR-005 (S2-27) or as an amendment to ADR-002, and the "Interfaces" section names the function, its input type (validated routine or draft, see A7) and its output type.
- **Given** the decision, **When** Sprint 3 starts, **Then** the timer engine can consume the same step list the preview shows without re-implementing the traversal (no second flatten anywhere; boundary rules still pass).
- **Given** the step list must carry what Sprint 3 needs (node path, round per enclosing block, set index, step kind, duration or reps target, exercise reference), **When** the output type is defined, **Then** it contains at least those fields, so Sprint 3 extends it rather than changes it.
- **Given** the open item in `BACKLOG.md` ("architect (Sprint 3): decide where `flatten` lives"), **When** this story is done, **Then** it is marked done there.

#### S2-02 — `FakeOfflineImages` can simulate estimate failure and a pending estimate (Sprint 1 carry-over)
**Module:** test (fakes), exercises (presentation tests) · **Owner:** core-dev
- **Given** `test/fakes/fake-offline-images.ts`, **When** a test needs it, **Then** it can be told to make the estimate fail (with an error code) or stay pending until released, and its own test proves both.
- **Given** the fake still passes `test/contracts/offline-images.contract.ts`, **When** the contract suite runs, **Then** it passes unchanged (Liskov).
- **Given** the offline-images section tests, **When** they use the new controls, **Then** the estimate-failure and loading states are covered through the fake (no ad-hoc stubs); presentation coverage does not drop.

#### S2-03 — One `removeFileQuietly` for the exercises file adapters (Sprint 1 carry-over)
**Module:** exercises (infrastructure) · **Owner:** core-dev
- **Given** `expo-photo-store.ts` and `expo-file-system-image-cache.ts` each had their own quiet-delete helper, **When** the refactor is done, **Then** both use the single helper in `file-cleanup.ts` and no other copy exists (QA greps for it).
- **Given** the refactor, **When** the existing photo-store and image-cache contract suites run, **Then** they pass unchanged and infrastructure coverage stays ≥ 90 % (refactor under green tests; no behaviour change).

### B. Routine domain (pure rules; builds on S0-21 / S0-22)

#### S2-04 — New nodes with sensible defaults (Factory)
**Module:** routines (domain) · **Owner:** core-dev
As the user, I want a newly added block, exercise or rest to be usable straight away, so that I only change what differs.
- **Given** a request for a new block, **When** it is created, **Then** it has a new branded `BlockId` (from `IdGenerator`), an empty label, **3** rounds (`DEFAULT_BLOCK_ROUNDS`), **0 s** rest between rounds, and no children (A5).
- **Given** a new rest, **When** it is created, **Then** it lasts **60 s** (`DEFAULT_REST_DURATION`) and has a new `RestStepId`.
- **Given** a new exercise step for an exercise whose tracked metrics include `time` but not `reps`, **When** it is created, **Then** its mode is `timed` with one set of **30 s** work (`DEFAULT_WORK_DURATION`) and **0 s** rest after the set. **Given** any other tracked metrics, **Then** its mode is `reps` with one set with no reps target ("until done") and 0 s rest after (A5).
- **Given** a new set added to an existing exercise step, **When** it is created, **Then** it copies the targets and rest of the step's last set (so "4 × 10 reps at 60 kg, 90 s rest" takes three taps after the first set).
- **Given** a node created by these factories inside a tree that is otherwise ready, **When** `validateRoutine` runs, **Then** the only possible issue is `routines.emptyBlock` for a new empty block (property test: new rests and new exercise steps never add validation issues).
- **Given** the factories, **When** they are named, **Then** the pattern is explicit (e.g. `RoutineNodeFactory` or TSDoc "Factory"), and they are reused by the templates (S2-08) and the editor (no second place that knows the defaults).

#### S2-05 — Immutable tree edits: add, update, remove, move
**Module:** routines (domain) · **Owner:** core-dev
As the user, I want every change in the editor to be applied by one set of rules, so that the tree can never get into a broken shape.
- **Given** a routine and a target block (by id), **When** a node is added, **Then** a new routine is returned with the node appended as the last child of that block; the original routine is unchanged (immutability test) and every untouched subtree is the same object (structural sharing, so the UI re-renders only what changed).
- **Given** a node id, **When** a block's label, rounds or rest between rounds, an exercise step's mode / exercise / sets, or a rest's duration is updated, **Then** only that node changes; **Given** an unknown id, **Then** `err` `routines.nodeNotFound` and nothing changes.
- **Given** a node id, **When** it is removed, **Then** it and its whole subtree are gone; **Given** the root id, **Then** `err` `routines.cannotRemoveRoot`.
- **Given** a node, **When** it is moved up or down, **Then** it swaps with its neighbour in the same parent; moving the first child up or the last child down returns the routine unchanged (no error, the UI disables the action, S2-19).
- **Given** a node and a destination block, **When** it is moved there ("Move to…"), **Then** it becomes the last child of the destination; **Given** the destination is the node itself or one of its descendants, **Then** `err` `routines.invalidMove` and nothing changes.
- **Given** a node, a destination block and an index (the drop target of drag-and-drop, decision Q4), **When** it is moved, **Then** it is placed at that index among the destination's children (index counted after the node is taken out of its old place; an index past the end means last), carrying its whole subtree; **Given** the destination is the node itself or one of its descendants, **Then** `err` `routines.invalidMove`; **Given** an index below 0 or not a whole number, **Then** `err` `routines.invalidMove`. Move up / Move down and "Move to…" are expressed through this **same** move operation (one reorder rule in the domain, no second one for gestures; property test: move up ≡ move to (same parent, index − 1)).
- **Given** a block whose rounds are set to a value that is not a whole number ≥ 1, or a duration below 0, **When** the edit is applied, **Then** the edit is still stored (drafts may be invalid) and `validateRoutine` reports it at the node's path (no second validation in the edit functions; DRY with S0-22).
- **Given** fast-check generated trees and edit sequences, **When** edits are applied, **Then**: node ids stay unique, the number of nodes changes only by add/remove, a move never changes the multiset of nodes, and remove-after-add restores an equal tree.

#### S2-06 — Flatten a routine into the step list
**Module:** routines (domain) or as decided in S2-01 · **Owner:** core-dev
As the user, I want to see exactly what the timer will play, so that I can check my routine before a workout.
- **Given** a block with N rounds, **When** it is flattened, **Then** its children appear N times, each step carries "round r of N" for **every** enclosing block that repeats (outermost first, e.g. "Round 2/3 · 1/2"), and `restBetweenRounds` (if > 0) appears between rounds but **not** after the last round (ADR-002).
- **Given** an exercise step with S sets, **When** it is flattened, **Then** each set is one work step carrying "set s of S", followed by its `restAfter` when > 0, except after the very last step of the routine.
- **Given** a timed set, **Then** its work step has its duration (and its reps target, if any, for display, e.g. EMOM); **Given** a reps set, **Then** its work step has its reps target or "until done" and no fixed duration.
- **Given** a standalone rest, **Then** it is one rest step; **Given** a rest with 0 s (invalid, S0-22), **Then** flattening behaves as decided in S2-01/A7 (it never runs on a tree it can't represent).
- **Given** every step, **When** it is emitted, **Then** it carries its origin: node path, exercise reference (work steps), and the kind of rest (after set / between rounds / standalone) so the preview can label it.
- **Given** the demo routine (demo 2), **When** it is flattened, **Then** the list is exactly the 11 steps of demo 3, in order.
- **Given** fast-check generated ready routines, **When** flattened, **Then** (ADR-002 properties): number of work steps = Σ sets × product of enclosing rounds; total timed duration = Σ over the tree of durations × enclosing rounds minus the rests that are not emitted; no step has a zero duration; flattening is deterministic (same input → equal output).
- **Given** `routines/domain`, **When** coverage runs, **Then** it is 100 %.

#### S2-07 — Estimate the total duration (decision Q1)
**Module:** routines (domain) · **Owner:** core-dev
As the user, I want to know roughly how long a routine takes, including rep-based sets, so that I can pick one that fits my time.
- **Given** a step list (S2-06), **When** the estimate is computed, **Then** it is computed **from the step list** (never by a second walk of the tree) as: exact time of every timed work step and every rest step, **plus** an estimate for each reps work step.
- **Given** a reps work step with a reps target R, **Then** its estimate is R × **3 s** (`ESTIMATED_SECONDS_PER_REP`); **Given** "until done" (no target), **Then** **30 s** (`ESTIMATED_UNTIL_DONE_DURATION`) (decision Q1).
- **Given** the result, **When** it is returned, **Then** it contains the total, the exact part, the estimated part and the number of rep-based steps, so the UI can show "about 7 min 48 s (1 min 48 s estimated for 3 rep-based sets)".
- **Given** a routine with only timed steps and rests, **Then** the estimated part is 0 and the total is exact.
- **Given** the demo routine, **Then** total 468 s, exact 360 s, estimated 108 s, 3 rep-based steps.
- **Given** fast-check step lists, **Then** total = exact + estimated, and adding a step never decreases the total.

#### S2-08 — Templates: Tabata, EMOM, superset, pyramid (Factory)
**Module:** routines (domain) · **Owner:** core-dev
As the user, I want to insert common workout structures in one step, so that I don't build them by hand every time.
Each template is a **Factory** registered in a template registry (adding a template = one new registration, no edits elsewhere). Parameters are validated; on success the template returns **ordinary nodes** (one block) built with the S2-04 factories; nothing in the tree remembers the template (decision Q3).
- **Tabata:** **Given** one exercise and the defaults (8 rounds, 20 s work, 10 s rest), **When** it is created, **Then** the result is a block labelled "Tabata", 8 rounds, 10 s rest between rounds, containing one timed exercise step with one set of 20 s and 0 s rest after; its step list has 15 steps and lasts **3 min 50 s** (A8).
- **EMOM:** **Given** one or more exercises, the defaults (10 rounds, 60 s interval) and an optional reps target per exercise, **When** it is created, **Then** the result is a block labelled "EMOM", 10 rounds, 0 s rest between rounds, containing one **timed** step per exercise, each one set of 60 s with its reps target and 0 s rest after (A9); with one exercise the step list lasts exactly 10 min.
- **Superset:** **Given** two or more exercises and the defaults (3 rounds, 10 reps each, 90 s rest between rounds), **When** it is created, **Then** the result is a block labelled "Superset", 3 rounds, 90 s rest between rounds, containing one reps step per exercise (one set, 10 reps, 0 s rest after); with two exercises the step list has 8 steps.
- **Pyramid:** **Given** one exercise and the defaults (from 12 reps down to 6, step 2, 60 s rest after each set, "back again" off), **When** it is created, **Then** the result is a block labelled "Pyramid", 1 round, containing one reps step with sets 12, 10, 8, 6, each with 60 s rest after; with "back again" on, the sets are 12, 10, 8, 6, 8, 10, 12; "from 6 to 12" gives 6, 8, 10, 12.
- **Given** invalid parameters (rounds not a whole number ≥ 1, a duration ≤ 0, fewer exercises than the template needs, pyramid step < 1 or from = to, reps < 1), **When** a template is created, **Then** `err` `templates.invalidParameters` listing **every** invalid parameter, and no node is created.
- **Given** the label of a template block, **When** it is created, **Then** it can be renamed like any block afterwards.
- **Given** fast-check valid parameters, **When** any template is created and inserted into an empty routine, **Then** `validateRoutine` passes and node ids are unique.

#### S2-09 — Duplicate a routine (deep copy)
**Module:** routines (domain) · **Owner:** core-dev
- **Given** a routine, **When** it is duplicated, **Then** the copy has a new `RoutineId` and a new id for **every** node, and is otherwise structurally equal (same order, rounds, sets, targets, rests, exercise references, notes) (property test over generated trees: no id is shared between original and copy, and mapping ids back gives an equal tree).
- **Given** the routine "Demo circuit" and no routine named "Demo circuit (copy)", **When** the copy's name is chosen, **Then** it is "Demo circuit (copy)"; if taken, "(copy 2)", "(copy 3)", … the first free number, within the 80-character name limit (A3). Routine names are not required to be unique (A3); this only avoids confusing copies. The architect decides whether this shares code with exercises' `suggestDuplicateName` (T6).
- **Given** a draft (invalid) routine, **When** it is duplicated, **Then** the copy is an equal draft (duplication never validates or repairs).

### C. Application and persistence

#### S2-10 — Routine repository and migration
**Module:** routines (application, infrastructure), shared (infrastructure) · **Owner:** core-dev
- **Given** the routine ports (reader/writer split if consumers differ, architect decides), **When** the contract suite runs, **Then** the in-memory fake and the SQLite adapter pass the **same** suite (Liskov) on a fresh `:memory:` database per test.
- **Given** a routine (ready or draft, any depth, including invalid values such as 0 rounds) is saved and read back, **When** compared, **Then** every field round-trips exactly through explicit row ⇄ domain mappers: tree shape and order, ids, labels, rounds, rests, modes, sets, targets at full precision (`Weight` kg, `Distance` m, `Duration`), notes.
- **Given** the routines schema, **When** `npm run db:generate` runs, **Then** a new versioned migration is generated (the Sprint 1 migration is never edited), and a migration test proves that a database in the Sprint 1 state (exercises seeded, custom exercises present) upgrades in one transaction with every exercise unchanged.
- **Given** a saved routine, **When** it is listed, **Then** the list returns a lightweight summary (id, name, last updated) without needing every tree in memory if the architect's layout allows; "last updated" comes from the `Clock` port.
- **Given** a routine is deleted, **When** it is read by id, **Then** it is not found (hard delete, A10); its rows are all gone (no orphan nodes).
- **Given** a storage failure, **When** any port method runs, **Then** it returns `err` (e.g. `routines.storageFailed`), never throws.

#### S2-11 — Routine use cases: create, save, get, list, duplicate, delete
**Module:** routines (application) · **Owner:** core-dev
- **Given** "create routine", **When** it runs, **Then** it returns a new unsaved routine with a new id, empty name and notes, and an empty root (no write until saved; decision Q6).
- **Given** "save routine" with any tree (draft or ready), **When** it runs, **Then** it is stored and the result says whether it is Ready or a Draft with its issues (S2-13). **Given** a name longer than 80 characters or notes longer than 2 000 (A3), **Then** `err` `routines.nameTooLong` / `routines.notesTooLong` and nothing is stored. The name is trimmed with inner whitespace collapsed before saving.
- **Given** "get routine" and an existing id, **Then** the routine is returned; **Given** an unknown id, **Then** `err` `routines.notFound`.
- **Given** "list routines", **When** it runs, **Then** it returns every routine as a list item with: name (or "Untitled routine" when empty), status Ready / Draft (+ number of problems), estimated total (Ready only, S2-07), number of exercises, ordered by last updated, newest first (A4).
- **Given** "duplicate routine" and an id, **When** it runs, **Then** the copy from S2-09 is stored immediately and returned; **Given** an unknown id, `err` `routines.notFound`.
- **Given** "delete routine" and an id, **When** it runs, **Then** the routine is removed; **Given** an unknown id, `err` `routines.notFound`.
- **Given** a repository failure, **When** any use case runs, **Then** it returns `err` and the failure is logged through `Logger`.
- **Given** the use cases, **When** tested, **Then** only in-memory fakes are used (`IdGenerator`, `Clock`, repository, exercise lookup); application coverage 100 % lines / ≥ 95 % branches.

#### S2-12 — Exercises for routines: picking and resolving references
**Module:** routines (application, infrastructure or as the architect decides), exercises (public API) · **Owner:** core-dev (architect fixes the contract in Phase 1, T3)
As the user, I want to pick exercises from my library and always see their names in my routines, even if I later delete one.
- **Given** the picker, **When** it searches, **Then** it uses the **same** matching rules as the library (Sprint 1 `FindExercises` / S1-09) through the `exercises` public API only (boundary rules pass; no copy of the search rules in `routines`).
- **Given** archived (deleted) exercises, **When** the picker searches, **Then** they never appear (decision Q2).
- **Given** a routine's exercise references, **When** they are resolved for the editor and the preview, **Then** each returns the exercise's name, its tracked metrics and whether it is custom or archived — **including archived exercises** (ADR-004 §6: readable by id with `includeArchived`); the `exercises` public API is extended for this if needed (architect, T3), test-first.
- **Given** a reference to an id that does not exist at all (corrupt data, a future import), **When** it is resolved, **Then** it is reported as "unknown" (not a crash), and S2-13 counts it as a problem.
- **Given** many steps referring to the same exercise, **When** references are resolved, **Then** each distinct exercise is looked up once per request (test with a counting fake).
- **Given** the cross-module dependency, **When** lint runs, **Then** `routines` imports `exercises` only through `@modules/exercises` (its `index.ts`) and there is no import cycle.

#### S2-13 — Routine readiness and preview (use case)
**Module:** routines (application) · **Owner:** core-dev
- **Given** a routine (saved or still being edited), **When** "check routine" runs, **Then** it returns Ready, or Draft with every issue and its node path: all `validateRoutine` issues (S0-22) **plus** `routines.unknownExercise` for each step whose exercise does not exist (S2-12). An **archived** exercise is not a problem (decision Q2).
- **Given** a Ready routine, **When** "preview routine" runs, **Then** it returns the step list (S2-06) with exercise names resolved and the duration estimate (S2-07); **Given** a Draft, **Then** it returns the issues and no step list (A7).
- **Given** the editor changes the in-memory tree, **When** the preview is requested again, **Then** it reflects the change without saving (preview never writes).
- **Given** the preview DTO, **When** it is built, **Then** it is produced from the shared flattening of S2-01 (no second traversal in `routines/application` or presentation).

#### S2-14 — Preferred units (decision Q5)
**Module:** settings (domain, application, infrastructure, presentation) · **Owner:** core-dev + ui-dev
As the user, I want to enter and see weights and distances in my own units.
- **Given** a fresh install, **When** units are read, **Then** they are **kg** and **metric** distance (`DEFAULT_UNITS`).
- **Given** Settings → **Units**, **When** I choose **lb** (or **mi**), **Then** the preference is stored, survives a restart, and every weight (distance) target in the routine editor and preview is shown in that unit; nothing stored changes (canonical kg / m at full precision).
- **Given** a weight entered as 135 lb, **When** it is saved and units are switched to kg and back, **Then** it shows 135 lb again (no rounding drift; display rounding only, A6).
- **Given** metric distance, **When** a distance is entered, **Then** the input offers **m** and **km**; it is shown in m below 1 km and in km from 1 km (A6). **Given** imperial, **Then** **mi**.
- **Given** the preference, **When** other modules need it, **Then** they read it through a `settings` public use case or port (architect, T5), never from storage directly.
- **Given** the preference store, **When** its contract suite runs, **Then** the fake and the real adapter pass the same suite.

### D. Presentation

#### S2-15 — Shared inputs: duration, weight, distance, whole numbers
**Module:** shared (ui) · **Owner:** ui-dev
- **Given** a duration input (accessibility label passed by the caller, e.g. "Work duration, set 1"), **When** I type `1:30`, `90` or `0:45`, **Then** it yields 90 s, 90 s, 45 s; invalid text (e.g. `1:75`, letters) shows "Enter minutes:seconds" and yields nothing (the domain still validates the value).
- **Given** a weight / distance input, **When** I type a decimal with `.` or `,`, **Then** it yields the number in the shown unit; the unit label (kg / lb / m / km / mi) is part of its accessibility label.
- **Given** a whole-number input (rounds, reps), **When** I type, **Then** only digits are accepted and an empty field yields "no value" (e.g. reps "until done").
- **Given** each input, **When** it renders, **Then** its touch target meets the theme minimum, and RNTL tests query it by accessibility label; presentation coverage ≥ 85 %.

#### S2-16 — Routines tab: list, status, new, duplicate, delete
**Module:** routines (presentation), app · **Owner:** ui-dev
- **Given** no routines, **When** the Routines tab opens, **Then** an empty state "No routines yet" with **New routine** is shown; the Sprint 0 "Coming soon" placeholder is gone.
- **Given** routines, **When** the tab opens, **Then** each row shows the name ("Untitled routine" if empty), **Ready** with its estimated duration ("about 8 min") or **Draft · n problems**, and the number of exercises, newest first (S2-11).
- **Given** a row, **When** I tap it, **Then** the editor opens for that routine (stack screen, S2-17). **Given** **New routine**, **Then** the editor opens with a new routine.
- **Given** a row's actions (long press or a "More" button, ui-dev decides; accessible by label), **When** I choose **Duplicate**, **Then** the copy appears at the top of the list; **When** I choose **Delete**, **Then** I am asked "Delete 'Demo circuit'?"; **Cancel** changes nothing, confirming removes it.
- **Given** loading or a failure, **Then** a loading state, or the inline `ErrorState` with **Retry** (S1-07) is shown.
- **Given** I come back from the editor, **When** the list shows again, **Then** created, edited and deleted routines are reflected.

#### S2-17 — Routine editor: name, notes, save, discard, problems
**Module:** routines (presentation), app · **Owner:** ui-dev
- **Given** the editor, **When** it opens, **Then** it shows the name and notes fields (accessibility labels "Routine name", "Notes"), the top-level nodes (S2-18), the status (Ready with total / Draft · n problems) and **Save**.
- **Given** any tree, **When** I tap **Save**, **Then** it is saved (draft or ready, decision Q6), a short confirmation is shown and the status updates; validation never blocks saving.
- **Given** a Draft, **When** I open the problems ("3 problems"), **Then** each problem shows its message from the domain (S0-22 messages, never re-written in the UI) and tapping one scrolls to and highlights the node at its path, expanding collapsed ancestors; the node itself also shows its problem inline (e.g. "A block needs at least one exercise, rest or block.").
- **Given** unsaved changes, **When** I leave (back button or header back), **Then** I am asked "Discard changes?"; **Keep editing** stays, **Discard** leaves without saving.
- **Given** a saved routine, **When** the app is closed completely and reopened, **Then** it is unchanged (device + SQLite integration test, S2-10).
- **Given** the screen, **When** it is tested, **Then** behaviour is tested through a view-model hook and RNTL queries by accessibility label; every edit calls the domain functions of S2-05 (no tree manipulation in components).

#### S2-18 — Nested block editor: add, edit blocks, collapse
**Module:** routines (presentation) · **Owner:** ui-dev
- **Given** the top level or any block, **When** I tap its **Add** action, **Then** I can choose **Exercise**, **Rest**, **Block** or **From template** (S2-22); the new node appears as the last child with the S2-04 defaults (an exercise opens the picker first, S2-21).
- **Given** a block, **When** it renders, **Then** it shows its label (or "Block" if empty), "3 rounds", the rest between rounds ("90 s rest between rounds", hidden when 0), its children indented by nesting level, and edit controls for label, rounds and rest between rounds (S2-15 inputs).
- **Given** nesting several levels deep, **When** it renders, **Then** each level is visually indented and announced with its depth (e.g. accessibility label "Block 'Warm-up', level 2, 3 rounds"); depth is not limited (S0-22 decision).
- **Given** a block, **When** I tap **Collapse**, **Then** its children are hidden and a one-line summary is shown ("3 rounds · 3 items"); **Expand** shows them again. Collapse state lives in the editor only and is not saved (A11); new blocks are expanded.
- **Given** a rest, **When** it renders, **Then** it shows "Rest 20 s" with a duration input.
- **Given** any node, **When** I tap **Remove**, **Then** it is removed (a block with children asks "Remove block and its n items?" first).
- **Given** a large routine (fixture with 100+ nodes), **When** the editor renders, **Then** it stays responsive (RNTL render under the test-time budget; device check on the reference phone, **(device)**).

#### S2-19 — Reorder and move nodes: drag-and-drop plus buttons (decision Q4)
**Module:** routines (presentation) · **Owner:** ui-dev (domain in S2-05, core-dev; drag library chosen by the architect, T8)
As the user, I want to reorder my routine by dragging, and still have buttons that always work (also with a screen reader), so that rearranging is quick and never blocked.

Buttons (accessible fallback, covered by Jest):
- **Given** a node, **When** I tap **Move up** / **Move down**, **Then** it swaps with its neighbour (S2-05); the first child's **Move up** and the last child's **Move down** are disabled and announced as disabled.
- **Given** a node, **When** I tap **Move to…**, **Then** a list of destinations shows the top level and every block by label and path (e.g. "Main circuit › Finisher"), without the node itself and its descendants; choosing one moves the node to the end of that block. "Move to…" is the guaranteed way to move a node into or out of a block.
- **Given** a move by any means (button or drop), **When** it completes, **Then** the moved node stays visible (scrolled into view) and focus stays on it for screen readers.

Drag-and-drop (gesture on the phone, logic in Jest):
- **Given** the drop handler of the editor view-model, **When** it is called with (node id, target parent block id, index), **Then** it calls the S2-05 domain `move` with exactly those arguments, and the resulting routine is **equal** to the one produced by the button path for the same move (e.g. drop the rest at index 0 ≡ **Move up** from index 1; drop into another block at the end ≡ **Move to…** that block). The component code only translates the gesture into (node, parent, index); it contains no reorder rule (Jest, view-model test).
- **Given** a drop whose target parent is the dragged block itself or one of its descendants, **When** the drop handler is called, **Then** the domain returns `err` `routines.invalidMove`, the routine is unchanged and the node snaps back to its old place (Jest for the handler; the snap-back animation is **(device)**). **Given** dragging a block, **When** the drop targets are computed, **Then** the block itself and its descendants are not offered as targets (Jest, pure function of the tree).
- **Given** a block with children, **When** it is dropped elsewhere, **Then** its whole subtree moves with it, in the same order (Jest via the drop handler).
- **Given** a dropped node, **When** the edit is applied, **Then** the editor counts it as an unsaved change and the preview / total reflect it like any other edit (S2-17, S2-23).
- **Given** each node row, **When** it renders, **Then** it has a drag handle (or long-press to drag, ui-dev decides with T8) with an accessibility label such as "Reorder 'Pushups'" and a hint that the Move buttons are the alternative; the **Move up / Move down / Move to…** actions stay reachable for screen readers on every node (RNTL queries them by label with the drag feature present).
- **Given** the editor on the reference phone, **When** I long-press / grab a node's drag handle and drag it within its block, **Then** the node follows my finger, the other nodes make room, and on release it lands at the drop position; the editor stays responsive while dragging with the large-routine fixture (S2-18) **(device)**.
- **Given** dragging a block, **When** I drag it on the phone, **Then** its children move with it visually and after the drop **(device)**.
- **Given** the architect found dragging into or out of nested blocks feasible in Expo Go (T8), **When** I drag a node over another block, **Then** it can be dropped into that block (and out of it to the parent level), resolving to the same domain `move` **(device)**; **Given** the architect did not, **Then** drag-and-drop reorders only within the node's parent block and the row's "Move to…" remains the way to move between blocks (the ADR records which).
- **Given** a drag in progress, **When** I release it outside a valid drop target, **Then** nothing changes and the node returns to its place; normal scrolling of the editor (without grabbing a handle) never starts a drag **(device)**.

#### S2-20 — Exercise step editor: mode, sets, targets, rest
**Module:** routines (presentation) · **Owner:** ui-dev
- **Given** an exercise step, **When** it renders, **Then** it shows the exercise name (with "Custom" badge if custom), the mode switch **Timed / Reps**, and one row per set with its targets and "Rest after".
- **Given** the exercise's tracked metrics (S2-12), **When** set rows render, **Then** they offer target fields only for the metrics it tracks (reps, weight, duration, distance; see Conventions), plus: in **Timed** mode a work duration field always (required, S0-22); in **Reps** mode a reps field always (empty = "until done"). A target that is already set for a metric the exercise no longer tracks stays stored and is still shown, with the hint "Not tracked by this exercise" (A12).
- **Given** I switch the mode, **When** it changes, **Then** no target value is deleted; switching to Timed fills a missing work duration with the default (S2-04).
- **Given** **Add set**, **When** tapped, **Then** a set is appended copying the last set (S2-04); **Remove set** removes that set (the last remaining set cannot be removed; the control is disabled).
- **Given** weights and distances, **When** they are entered and shown, **Then** they use the preferred units (S2-14) and the shared inputs (S2-15).
- **Given** **Change exercise**, **When** I pick another exercise (S2-21), **Then** the step keeps its mode, sets and targets and refers to the new exercise.
- **Given** a step whose exercise is archived, **When** it renders, **Then** the name is shown with "(deleted)" and **Change exercise** is offered (decision Q2); **Given** an unknown exercise, **Then** "Exercise not found" and **Change exercise**, and the step counts as a problem (S2-13).

#### S2-21 — Exercise picker
**Module:** routines (presentation) (or an `exercises` public component, architect decides, T3) · **Owner:** ui-dev
- **Given** **Add → Exercise** or **Change exercise**, **When** the picker opens, **Then** it shows the library with the search field "Search exercises" and the muscle / equipment / category filters, with the same results and order as the Exercises tab (S2-12; no re-implemented matching).
- **Given** I tap an exercise, **When** the picker closes, **Then** the new step (or changed step) uses it, with the mode default from its tracked metrics (S2-04).
- **Given** archived exercises, **Then** they are never listed; custom exercises show the "Custom" badge.
- **Given** I cancel the picker from **Add → Exercise**, **Then** no step is added.
- **Given** the library is still being seeded or failed (Sprint 1 S1-13), **Then** the picker shows the same loading / error-with-Retry states as the Exercises tab.

#### S2-22 — Insert a template
**Module:** routines (presentation) · **Owner:** ui-dev
- **Given** **Add → From template**, **When** I choose Tabata, EMOM, Superset or Pyramid, **Then** a form shows its parameters prefilled with the defaults of S2-08 and the exercise slot(s) to fill from the picker (S2-21), plus a one-line description and the resulting duration ("3 min 50 s"), updated as I change parameters.
- **Given** invalid parameters or missing exercises, **When** I tap **Insert**, **Then** nothing is inserted and each problem is shown next to its field, with messages mapped from `templates.invalidParameters` (never re-implemented in the UI).
- **Given** valid parameters, **When** I tap **Insert**, **Then** the template's block is appended to the block I opened **Add** from, expanded, and fully editable like any other block (decision Q3).
- **Given** the template list, **When** it renders, **Then** it comes from the template registry (S2-08), so a new registered template appears without UI changes (test with an extra registered fake template).

#### S2-23 — Live preview
**Module:** routines (presentation) · **Owner:** ui-dev
- **Given** a Ready routine in the editor, **When** I open **Preview** (a toggle **Edit / Preview** in the editor, A7), **Then** it shows the total ("about 7 min 48 s"), the estimated part ("1 min 48 s estimated for 3 rep-based sets", S2-07) and the numbered step list: each work step with exercise name, "40 s" / "12 reps" / "until done", targets (weight, distance) in the preferred units, "Set s/S" when S > 1, "Round r/N" per repeating block; each rest as "Rest 20 s", "Rest 90 s · between rounds" or "Rest 60 s · after set".
- **Given** any edit in the editor, **When** I switch to Preview (or the total in the editor header updates), **Then** it reflects the unsaved change immediately (S2-13).
- **Given** a Draft, **When** I open Preview, **Then** it shows "Fix n problems to see the preview" with the problem list (tapping one jumps to it, S2-17) instead of a partial list (A7).
- **Given** a long step list (fixture with 500+ steps), **When** it renders, **Then** it is virtualised (RNTL asserts the mounted row count stays below a named constant).
- **Given** the preview, **When** it is tested, **Then** the shown steps and total come from the use case (S2-13); the screen performs no counting, flattening or duration math.

### E. Verification and documentation

#### S2-24 — Demo routine acceptance test (Jest, no E2E)
**Module:** routines (presentation, application), test · **Owner:** ui-dev (QA reviews)
- **Given** the editor wired to in-memory fakes (exercise library with "Pushups" and "Bodyweight Squat"), **When** the test builds the demo routine through the UI by accessibility labels (new routine, name, add block, 3 rounds, 90 s rest between rounds, add Pushups timed 40 s, add rest 20 s, add Squats reps 12, Save), **Then** the stored routine has that tree, the status is Ready, and the preview shows "about 7 min 48 s" and the 11 steps of demo 3.
- **Given** this test, **When** it is written, **Then** it is written **first** (outside-in) and seen failing before the editor exists (TDD evidence in the report).

#### S2-25 — Mutation testing on `routines/domain`
**Module:** tooling · **Owner:** qa-engineer
- **Given** the end of the sprint, **When** QA is ready, **Then** QA **asks the user before running Stryker** (memory limits on the development machine) and, if allowed, runs it scoped to `src/modules/routines/domain`, one worker, memory-capped (command in sprint-1 "Mutation testing"); score ≥ 80 %, surviving mutants listed and killed test-first.
- **Given** the user allows a second run, **Then** the pending Sprint 1 run on `src/modules/exercises/domain` (S1-08.11) is done the same way; otherwise it stays in the backlog.

#### S2-26 — Phone checklist (manual, Expo Go and release APK)
**Module:** tooling (manual checklist) · **Owner:** qa-engineer
- **Given** the reference phone, **When** QA writes the checklist (Phase 3, run by the user), **Then** it covers: demo criteria 1–7; the in-app update from the Sprint 1 build keeping exercises (routines saved in Expo Go are not expected in the APK: separate app storage); restart persistence of ready and draft routines; editor responsiveness with a large routine (S2-18); unit switch kg ↔ lb (S2-14); a routine with an exercise that is deleted afterwards (Q2: "(deleted)" shown, still Ready); Android back with unsaved changes (S2-17); every **(device)** AC of S2-19: drag-and-drop reordering within a block, dragging a block with its children, dropping outside a target, dragging into / out of nested blocks if offered (T8), responsiveness while dragging a large routine, and the Move up / Move down / Move to… buttons with TalkBack on.
- **Given** the results, **When** the QA report is written, **Then** it lists phone model, Android version, build numbers and every failed step.

#### S2-27 — ADR-005: Routine builder
**Module:** docs · **Owner:** architect
- **Given** `docs/adr/005-routine-builder.md` (name chosen by the architect), **When** it is read, **Then** it records: where flattening lives and how `workout` will consume it (S2-01); the step list type; how the tree is stored (tables vs a JSON document, T4) and versioned for future node kinds and the Sprint 6 backup; how `routines` reads exercises across the module boundary (T3); how editor state is held (T7); the units preference (T5); the template registry; the drag-and-drop library and approach (T8): why it was chosen, that it works in Expo Go and the release APK, whether dragging into / out of nested blocks is offered, and how a drop resolves to the S2-05 `move`; new dependencies (if any) and whether each works in Expo Go.
- **Given** the patterns used (e.g. Factory for new nodes and templates, Registry for templates, Iterator/Visitor for flatten, Repository + Data Mapper, MVVM for the editor), **When** the ADR is read, **Then** each is named with the problem it solves here.

---

## Work split

**Phase 1 — architect first (blocking, small).**
- S2-01 (where flattening lives) and T1–T8 below; record the answers in "Architect rulings".
- Define the routines application ports, use-case signatures, DTOs (routine list item, editor view, preview / step list), error codes and DI tokens in the "Interfaces" section, with type-only stub files (as in Sprint 1), plus the `exercises` and `settings` public API additions S2-12 / S2-14 need.
- Add any new dependency in one go (possibly a drag-and-drop library, T8; prefer what Expo already bundles) and keep `npx expo-doctor` green. Draft S2-27.

**Phase 2 — core-dev and ui-dev in parallel, on files that don't overlap** (exact paths fixed by the architect in Phase 1).

| Story | core-dev | ui-dev |
|---|---|---|
| S2-02 FakeOfflineImages controls | all | — |
| S2-03 One `removeFileQuietly` | all | — |
| S2-04 Node defaults (Factory) | all | — |
| S2-05 Tree edits | all | — |
| S2-06 Flatten | all | — |
| S2-07 Duration estimate | all | — |
| S2-08 Templates | all | — |
| S2-09 Duplicate (deep copy) | all | — |
| S2-10 Repository + migration | all | — |
| S2-11 Routine use cases | all | — |
| S2-12 Exercise references | ports, adapter, `exercises` API addition | — |
| S2-13 Readiness + preview use case | all | — |
| S2-14 Preferred units | domain, use cases, store | Settings → Units section |
| S2-15 Shared inputs | — | all |
| S2-16 Routines tab | — | all |
| S2-17 Editor shell | — | all |
| S2-18 Block editor | — | all |
| S2-19 Reorder / move | (domain in S2-05) | all |
| S2-20 Exercise step editor | — | all |
| S2-21 Exercise picker | (S2-12) | all |
| S2-22 Insert a template | (registry in S2-08) | all |
| S2-23 Live preview | (S2-13) | all |
| S2-24 Demo acceptance test | — | all (written first) |

**Order inside Phase 2.** core-dev's **first** deliverable unblocks ui-dev: the node factories (S2-04), the tree edit functions (S2-05) and fakes for the routine use cases and exercise lookup, plus routine builders extended in `test/builders/` if needed (the Sprint 0 `aRoutine()` / `aBlock()` builders already exist). Until then, ui-dev does S2-15, S2-24 (red) and presentational components with plain view props.

**Phase 3 — qa-engineer.** Verify every AC, run `npx tsc --noEmit`, `npm run lint`, `npm test -- --coverage`, `npx expo-doctor`, ask the user about Stryker (S2-25), write the S2-26 checklist.

**Architect closes** with ADR-005 finalised and a design review of all stories.

---

## Interfaces (architect, Phase 1 — stable contract for Phase 2)

The contract files below **already exist** (types, ports, use-case types and DI tokens only; tokens are tested in `src/modules/routines/application/ports.test.ts`, `src/modules/settings/application/ports.test.ts` and the extended `src/modules/exercises/application/ports.test.ts`). Phase 2 adds implementations **next to** them, test-first; the "Phase 2:" TSDoc paragraph in each file names what goes there. Changing an existing signature is an architect decision: ask first, don't edit it silently. Design rationale: ADR-005 (Proposed). Rulings: "Architect rulings on S2-01 and T1–T8" below.

### Folder layout per layer

| Path | Layer | Exists now (architect) | Phase 2 adds (owner) |
|---|---|---|---|
| `src/shared/domain/tracked-metric.ts` (+ test) | shared domain | `TRACKED_METRICS`, `TrackedMetric`, `normaliseTrackedMetrics` — **moved** from exercises (T3); `exercises/domain/tracked-metric.ts` re-exports it | — |
| `src/shared/domain/duration.ts` | shared domain | — | `durationConstant(seconds: number): Duration` (throws on invalid input: for named constants only; user input goes through `durationFromSeconds`) (core-dev) |
| `src/shared/domain/display-text.ts`, `free-name.ts` (new) | shared domain | — | `normaliseDisplayText`, `characterCount` (moved from `exercises/domain/comparison-key.ts`, which re-exports `normaliseDisplayText` so the exercises API is unchanged); `firstFreeName(base, { maxLength, suffixFor(attempt), isTaken(candidate) })`; `exercises/domain/duplicate-name.ts` refactored onto it under green tests (T6) (core-dev) |
| `src/modules/routines/domain/routine.ts` | domain | Sprint 0 tree + `RoutineNodeId` | — |
| `…/domain/routine-node-factory.ts` | domain | `NodeIdSource`, `BlockContents`, `RoutineNodeFactory` | `DEFAULT_*` constants, `defaultExerciseMode`, `createRoutineNodeFactory` (core-dev, **first deliverable**) |
| `…/domain/routine-iterator.ts` | domain | `LocatedNode` | `locateNodes`, `locateNode`, `exerciseIdsOf`, `countExerciseSteps`; `validate-routine.ts` switches to it (core-dev, **first deliverable**) |
| `…/domain/routine-edits.ts` | domain | `RoutineEditErrorCode`, `RoutineEditError`, `BlockChanges`, `SetChanges`, `MoveTarget`, `MoveDestination` | the edit functions listed in its TSDoc, incl. `moveNode`, `moveNodeUp/Down/Into`, `listMoveDestinations` (core-dev, **first deliverable**) |
| `…/domain/routine-details.ts` | domain | `RoutineDetailsErrorCode`, `RoutineDetailsIssue`, `RoutineDetailsError` | `ROUTINE_LIMITS`, `normaliseRoutineDetails` (core-dev) |
| `…/domain/step-list.ts` | domain | `PlannedStep` (= `PlannedTimedWork \| PlannedRepsWork \| PlannedRest`), `PlannedWork`, `RestOrigin`, `RoundPosition`, `SetPosition`, `StepList` (S2-01) | — |
| `…/domain/flatten-routine.ts` (new) | domain | — | `flattenRoutine(routine: ValidatedRoutine): StepList` (core-dev) |
| `…/domain/duration-estimate.ts` | domain | `DurationEstimate` | `ESTIMATED_SECONDS_PER_REP`, `ESTIMATED_UNTIL_DONE_DURATION`, `estimateDuration` (core-dev) |
| `…/domain/routine-readiness.ts` | domain | `UnknownExerciseIssue`, `RoutineIssue`, `RoutineReadiness` | `checkReadiness` (core-dev) |
| `…/domain/routine-templates.ts` + `…/domain/templates/` (new folder) | domain | `TemplateField`, `TemplateExerciseSlot`, `TemplateValue(s)`, `TemplateIssueCode`, `TemplateIssue`, `TemplateParametersError`, `RoutineTemplate`, `TemplateRegistry` | `tabata.ts`, `emom.ts`, `superset.ts`, `pyramid.ts` (+ `*_DEFAULTS`), shared parameter validation, `createTemplateRegistry`, `BUILT_IN_TEMPLATES`, `defaultTemplateValues`, `previewTemplate` (core-dev) |
| `…/domain/routine-copy.ts` (new) | domain | — | `copyRoutine(routine, newId: NodeIdSource, name)`, `suggestCopyName(name, takenNames)` (core-dev) |
| `src/modules/routines/application/routine-repository.ts` | application | `RoutineReader`, `RoutineWriter` (+ tokens), `StoredRoutine`, `RoutineStorageError` | — |
| `…/application/routine-dtos.ts` | application | `RoutineExercise(s)`, `RoutineCheck`, `PreviewStep`, `RoutinePreview`, `RoutineListStatus`, `RoutineListItem`, `SaveRoutineResult` | — |
| `…/application/routine-errors.ts` | application | `RoutineNotFoundError`, `RoutineLookupError`, `RoutineExercisesError`, `ListRoutinesError`, `SaveRoutineError`, `CreateExerciseStepError` | — |
| `…/application/routine-editing.ts` | application | `RoutineNodeFactoryToken`, `RoutineTemplateRegistryToken` | — |
| `…/application/<use-case>.ts` (9 files) | application | use-case function type + token each (list below) | `create<UseCase>(deps)` in the same file; one shared helper for "resolve exercises → readiness → estimate" (new file, e.g. `routine-inspection.ts`) (core-dev) |
| `src/modules/routines/infrastructure/` (new files) | infrastructure | — | `routines.schema.ts`, `routine-document.ts` (v1 encoder/decoder, Data Mapper), `sqlite-routine-store.ts` (implements both ports) (core-dev) |
| `src/modules/routines/presentation/` | presentation | Sprint 0 placeholder screen | list screen, editor screen + view models, rows, `editor-rows.ts` + `resolve-drop.ts` (pure, T8), preview, template form (ui-dev) |
| `src/modules/exercises/application/exercise-dtos.ts` | application | + `ExerciseReference` | mapper `toExerciseReference` in `exercise-dto-mappers.ts` (core-dev) |
| `src/modules/exercises/application/get-exercise-references.ts` | application | `GetExerciseReferences` + token | `createGetExerciseReferences` (core-dev) |
| `src/modules/exercises/presentation/` | presentation | — | `exercise-picker.tsx` (+ view model reuse of the library hook, filters, rows), exported as `ExercisePicker` (ui-dev) |
| `src/modules/settings/domain/unit-preferences.ts` | domain | `DistanceSystem`, `UnitPreferences` | `DEFAULT_UNITS`, `DISTANCE_UNITS_BY_SYSTEM`, `distanceInputUnits`, `distanceDisplayUnit` (core-dev) |
| `src/modules/settings/application/unit-preferences-store.ts`, `get-unit-preferences.ts`, `set-unit-preferences.ts` | application | port + use-case types + tokens, `SettingsStorageError` | `create…` factories (core-dev) |
| `src/modules/settings/infrastructure/` (new files) | infrastructure | — | `settings.schema.ts` (`settings` key-value table), `sqlite-unit-preferences-store.ts` (core-dev) |
| `src/modules/settings/presentation/` | presentation | Settings screen | Units section, `useUnitPreferences` hook (exported for other modules) (ui-dev) |
| `src/shared/ui/` | shared ui | — | `DurationInput`, `WeightInput`, `DistanceInput`, `WholeNumberInput`, formatting helpers (`m:ss`, ≤ 2 decimals) (ui-dev) |
| `test/setup/gesture-and-animation.ts`, `test/toolchain/drag-and-drop-modules.test.tsx`, `jest.config.js` | test tooling | Jest setup for Gesture Handler / Reanimated / Worklets (T8) | — |

### Exact signatures (as in the files; the files and their TSDoc are authoritative)

```ts
// ---- shared domain ----
type TrackedMetric = 'weight' | 'reps' | 'time' | 'distance' | 'rpe';      // moved from exercises (T3)
// Phase 2: durationConstant(seconds): Duration; normaliseDisplayText(raw): string; characterCount(text): number
//          firstFreeName(base: string, options: { maxLength: number; suffixFor(attempt: number): string; isTaken(candidate: string): boolean }): string

// ---- routines domain ----
type RoutineNodeId = BlockId | ExerciseStepId | RestStepId;
type NodeIdSource = () => string;
interface BlockContents { label?: string; repeat?: number; restBetweenRounds?: Duration; children?: readonly RoutineNode[] }
interface RoutineNodeFactory {
  routine(): Routine;                                        // empty name/notes, root: 1 round, 0 s, no children
  block(contents?: BlockContents): Block;                    // '' label, 3 rounds, 0 s, no children
  rest(duration?: Duration): RestStep;                       // 60 s
  exerciseStep(exerciseId: ExerciseId, trackedMetrics: readonly TrackedMetric[]): ExerciseStep;  // default mode
  exerciseStepWith(exerciseId: ExerciseId, mode: ExerciseMode, sets: readonly ExerciseSet[]): ExerciseStep;
}
// Phase 2: DEFAULT_BLOCK_ROUNDS = 3; DEFAULT_REST_BETWEEN_ROUNDS = 0 s; DEFAULT_REST_DURATION = 60 s;
//          DEFAULT_WORK_DURATION = 30 s; DEFAULT_REST_AFTER_SET = 0 s;
//          defaultExerciseMode(trackedMetrics): ExerciseMode; createRoutineNodeFactory(newId: NodeIdSource): RoutineNodeFactory

interface LocatedNode { node: RoutineNode; path: NodePath; parentId: BlockId | null; index: number; siblingCount: number; depth: number }
// Phase 2: locateNodes(routine): readonly LocatedNode[]   (root first, depth-first, parents before children)
//          locateNode(routine, id: RoutineNodeId): LocatedNode | null
//          exerciseIdsOf(routine): ReadonlySet<ExerciseId>; countExerciseSteps(routine): number

type RoutineEditErrorCode = 'routines.nodeNotFound' | 'routines.cannotRemoveRoot' | 'routines.invalidMove'
  | 'routines.setNotFound' | 'routines.cannotRemoveLastSet' | 'routines.labelTooLong';
type RoutineEditError = DomainError<RoutineEditErrorCode>;
interface BlockChanges { label?: string; repeat?: number; restBetweenRounds?: Duration }
interface SetChanges { target?: SetTarget; restAfter?: Duration }
interface MoveTarget { parentId: BlockId; index: number }          // index counted after removal; past the end = last
interface MoveDestination { blockId: BlockId; path: NodePath; isTopLevel: boolean; labels: readonly string[] }
// Phase 2 (each returns Result<Routine, RoutineEditError> unless noted):
//   addNode(routine, parentId: BlockId, node: RoutineNode)
//   removeNode(routine, nodeId: RoutineNodeId)
//   updateBlock(routine, blockId: BlockId, changes: BlockChanges)
//   updateRest(routine, restId: RestStepId, duration: Duration)
//   changeExercise(routine, stepId: ExerciseStepId, exerciseId: ExerciseId)
//   setExerciseMode(routine, stepId: ExerciseStepId, mode: ExerciseMode)
//   addSet(routine, stepId) / removeSet(routine, stepId, setIndex: number) / updateSet(routine, stepId, setIndex: number, changes: SetChanges)
//   updateRoutineDetails(routine, changes: { name?: string; notes?: string }): Routine
//   moveNode(routine, nodeId: RoutineNodeId, target: MoveTarget)
//   moveNodeUp(routine, nodeId) / moveNodeDown(routine, nodeId) / moveNodeInto(routine, nodeId, parentId: BlockId)
//   listMoveDestinations(routine, nodeId: RoutineNodeId): readonly MoveDestination[]

type RoutineDetailsErrorCode = 'routines.nameTooLong' | 'routines.notesTooLong';
interface RoutineDetailsIssue extends DomainError<RoutineDetailsErrorCode> { field: 'name' | 'notes' }   // details.maximum
interface RoutineDetailsError extends DomainError<'routines.invalidDetails'> { issues: readonly RoutineDetailsIssue[] }
// Phase 2: ROUTINE_LIMITS = { nameMaxLength: 80, notesMaxLength: 2_000, blockLabelMaxLength: 40 }
//          normaliseRoutineDetails(routine): Result<Routine, RoutineDetailsError>

// Step list (S2-01)
interface RoundPosition { blockId: BlockId; number: number; of: number }   // 1-based, repeat > 1 only, outermost first
interface SetPosition { number: number; of: number }                         // 1-based
// common origin: path: NodePath; rounds: readonly RoundPosition[]
interface PlannedTimedWork { kind: 'work-timed'; exerciseStepId; exerciseId; set: SetPosition; duration: Duration; target: SetTarget; …origin }
interface PlannedRepsWork  { kind: 'work-reps';  exerciseStepId; exerciseId; set: SetPosition; reps: number | null; target: SetTarget; …origin }
type RestOrigin = 'afterSet' | 'betweenRounds' | 'standalone';
interface PlannedRest { kind: 'rest'; restOrigin: RestOrigin; duration: Duration; restStepId: RestStepId | null; …origin }
type PlannedWork = PlannedTimedWork | PlannedRepsWork;  type PlannedStep = PlannedWork | PlannedRest;  type StepList = readonly PlannedStep[];
// Phase 2: flattenRoutine(routine: ValidatedRoutine): StepList

interface DurationEstimate { total: Duration; exact: Duration; estimated: Duration; repBasedStepCount: number }
// Phase 2: ESTIMATED_SECONDS_PER_REP = 3; ESTIMATED_UNTIL_DONE_DURATION = 30 s; estimateDuration(steps: StepList): DurationEstimate

interface UnknownExerciseIssue extends DomainError<'routines.unknownExercise'> { path: NodePath }
type RoutineIssue = RoutineValidationIssue | UnknownExerciseIssue;
type RoutineReadiness = { status: 'ready'; routine: ValidatedRoutine } | { status: 'draft'; issues: readonly RoutineIssue[] };
// Phase 2: checkReadiness(routine, knownExerciseIds: ReadonlySet<ExerciseId>): RoutineReadiness

type TemplateField =
  | { kind: 'wholeNumber'; key: string; label: string; defaultValue: number; minimum: number }
  | { kind: 'duration'; key: string; label: string; defaultValue: Duration }
  | { kind: 'toggle'; key: string; label: string; defaultValue: boolean }
  | { kind: 'exercises'; key: string; label: string; minimum: number; maximum: number | null; withRepsTarget: boolean };
interface TemplateExerciseSlot { exerciseId: ExerciseId; reps?: number }
type TemplateValue = number | Duration | boolean | readonly TemplateExerciseSlot[];
type TemplateValues = Readonly<Record<string, TemplateValue>>;
type TemplateIssueCode = 'routines.templateValueMissing' | 'routines.templateWholeNumberRequired' | 'routines.templateDurationRequired'
  | 'routines.templateTooFewExercises' | 'routines.templateTooManyExercises' | 'routines.templateRepsInvalid' | 'routines.templateSameEnds';
interface TemplateIssue extends DomainError<TemplateIssueCode> { field: string }
interface TemplateParametersError extends DomainError<'routines.invalidTemplateParameters'> { issues: readonly TemplateIssue[] }
interface RoutineTemplate { key: string; name: string; description: string; fields: readonly TemplateField[];
  create(factory: RoutineNodeFactory, values: TemplateValues): Result<Block, TemplateParametersError> }
interface TemplateRegistry { list(): readonly RoutineTemplate[]; find(key: string): RoutineTemplate | null }
// Phase 2: createTemplateRegistry(templates): TemplateRegistry; BUILT_IN_TEMPLATES; defaultTemplateValues(template): TemplateValues;
//          previewTemplate(template, values): Result<DurationEstimate, TemplateParametersError>
// Field keys: tabata { exercise, rounds, work, rest }; emom { exercises (withRepsTarget), rounds, interval };
//             superset { exercises (minimum 2), rounds, reps, restBetweenRounds }; pyramid { exercise, from, to, step, restAfter, backAgain }

// Phase 2 (routine-copy.ts): copyRoutine(routine, newId: NodeIdSource, name: string): Routine; suggestCopyName(name, takenNames: readonly string[]): string

// ---- routines application: ports (every method: never throws/rejects) ----
type RoutineStorageError = DomainError<'routines.storageFailed'>;
interface StoredRoutine { routine: Routine; updatedAt: Instant }
interface RoutineReader {
  findById(id: RoutineId): Promise<Result<StoredRoutine | null, RoutineStorageError>>;
  list(): Promise<Result<readonly StoredRoutine[], RoutineStorageError>>;          // any order
}
interface RoutineWriter {
  save(routine: Routine, updatedAt: Instant): Promise<Result<void, RoutineStorageError>>;   // insert or replace
  delete(id: RoutineId): Promise<Result<boolean, RoutineStorageError>>;                      // false = unknown id
}

// ---- routines application: DTOs ----
type RoutineExercise = ({ status: 'available' } & ExerciseReference) | { status: 'unknown'; id: ExerciseId };
type RoutineExercises = ReadonlyMap<ExerciseId, RoutineExercise>;
type RoutineCheck =
  | { status: 'ready'; estimate: DurationEstimate; exercises: RoutineExercises }
  | { status: 'draft'; issues: readonly RoutineIssue[]; exercises: RoutineExercises };
type PreviewStep = (PlannedWork & { number: number; exercise: RoutineExercise /* 'available' */ }) | (PlannedRest & { number: number });
type RoutinePreview = { status: 'ready'; estimate: DurationEstimate; steps: readonly PreviewStep[] } | { status: 'draft'; issues: readonly RoutineIssue[] };
type RoutineListStatus = { status: 'ready'; estimate: DurationEstimate } | { status: 'draft'; problemCount: number };
interface RoutineListItem { id: RoutineId; name: string /* '' → "Untitled routine" */; readiness: RoutineListStatus; exerciseCount: number; updatedAt: Instant }
interface SaveRoutineResult { routine: Routine; check: RoutineCheck }

// ---- routines application: errors and use cases (each never rejects; failures logged) ----
type RoutineNotFoundError = DomainError<'routines.notFound'>;
type RoutineLookupError = RoutineNotFoundError | RoutineStorageError;
type RoutineExercisesError = ExerciseLibraryError;
type ListRoutinesError = RoutineStorageError | RoutineExercisesError;
type SaveRoutineError = RoutineDetailsError | RoutineExercisesError | RoutineStorageError;
type CreateExerciseStepError = DomainError<'routines.unknownExercise'> | RoutineExercisesError;
type CreateRoutine = () => Routine;                                                         // unsaved (Q6)
type GetRoutine = (id: RoutineId) => Promise<Result<Routine, RoutineLookupError>>;
type SaveRoutine = (routine: Routine) => Promise<Result<SaveRoutineResult, SaveRoutineError>>;
type ListRoutines = () => Promise<Result<readonly RoutineListItem[], ListRoutinesError>>;   // newest first
type DuplicateRoutine = (id: RoutineId) => Promise<Result<RoutineId, RoutineLookupError>>; // stored immediately
type DeleteRoutine = (id: RoutineId) => Promise<Result<void, RoutineLookupError>>;
type CheckRoutine = (routine: Routine) => Promise<Result<RoutineCheck, RoutineExercisesError>>;      // never writes
type PreviewRoutine = (routine: Routine) => Promise<Result<RoutinePreview, RoutineExercisesError>>;  // never writes
type CreateExerciseStep = (exerciseId: ExerciseId) => Promise<Result<ExerciseStep, CreateExerciseStepError>>;

// ---- exercises public API addition (S2-12) ----
interface ExerciseReference { id: ExerciseId; name: string; isCustom: boolean; isArchived: boolean; trackedMetrics: readonly TrackedMetric[] }
type GetExerciseReferences = (ids: readonly ExerciseId[]) => Promise<Result<ReadonlyMap<ExerciseId, ExerciseReference>, ExerciseLibraryError>>;
// includes archived; unknown ids absent; each distinct id read once; awaits EnsureLibrarySeeded

// ---- settings (S2-14) ----
type DistanceSystem = 'metric' | 'imperial';
interface UnitPreferences { weight: WeightUnit /* 'kg' | 'lb' */; distance: DistanceSystem }
// Phase 2: DEFAULT_UNITS = { weight: 'kg', distance: 'metric' }; DISTANCE_UNITS_BY_SYSTEM; distanceInputUnits(system): readonly DistanceUnit[];
//          distanceDisplayUnit(distance: Distance, system): DistanceUnit
type SettingsStorageError = DomainError<'settings.storageFailed'>;
interface UnitPreferencesStore { load(): Promise<Result<UnitPreferences | null, SettingsStorageError>>; save(p: UnitPreferences): Promise<Result<void, SettingsStorageError>> }
type GetUnitPreferences = () => Promise<Result<UnitPreferences, SettingsStorageError>>;      // DEFAULT_UNITS when none saved
type SetUnitPreferences = (preferences: UnitPreferences) => Promise<Result<void, SettingsStorageError>>;
```

**DI tokens.** `routines.<Name>`: ports `RoutineReader`, `RoutineWriter`; domain services `RoutineNodeFactory`, `RoutineTemplateRegistry`; use cases `CreateRoutine`, `GetRoutine`, `SaveRoutine`, `ListRoutines`, `DuplicateRoutine`, `DeleteRoutine`, `CheckRoutine`, `PreviewRoutine`, `CreateExerciseStep`. `exercises.GetExerciseReferences`. `settings.<Name>`: port `UnitPreferencesStore`; use cases `GetUnitPreferences`, `SetUnitPreferences`. All exported from the modules' `index.ts`.

### Error codes

| Code | Raised by | What the UI does |
|---|---|---|
| `routines.nodeNotFound` | tree edits (stale id) | nothing changes; not reachable from the UI normally (generic message if it happens) |
| `routines.cannotRemoveRoot` | `removeNode(root)` | not offered by the UI |
| `routines.invalidMove` | `moveNode` (target = node or descendant; index < 0 or not whole) | drop: snap back, nothing changes; buttons never produce it |
| `routines.setNotFound` / `routines.cannotRemoveLastSet` | set edits | **Remove set** disabled on the only set |
| `routines.labelTooLong` (`maximum`) | `updateBlock` | label input capped at 40 (`ROUTINE_LIMITS.blockLabelMaxLength`) |
| `routines.invalidDetails` + issues `routines.nameTooLong` / `routines.notesTooLong` (`maximum`) | `SaveRoutine` (`normaliseRoutineDetails`) | nothing stored; message next to the field ("Use at most 80 characters") |
| validation issues (S0-22): `routines.emptyName`, `invalidRepeat`, `emptyBlock`, `noSets`, `missingDuration` (`setIndex`), `invalidReps` (`setIndex`), `zeroRest`, `duplicateNodeId` | `validateRoutine` via `checkReadiness` | Draft · n problems; each shown with its domain message, inline at its node, tap jumps to the path |
| `routines.unknownExercise` (path) | `checkReadiness`; `CreateExerciseStep` | "Exercise not found" + **Change exercise**; counts as a problem |
| `routines.invalidTemplateParameters` + issues `routines.template*` (`field`, `minimum`/`maximum` where relevant) | `RoutineTemplate.create`, `previewTemplate` | nothing inserted; each message next to its field |
| `routines.notFound` | get / duplicate / delete | editor: "Routine not found" with a way back; list: refresh |
| `routines.storageFailed` (`cause`) | repository ports | inline `ErrorState` with **Retry** (logged) |
| `exercises.storageFailed`, `exercises.seedAssetInvalid`, `exercises.seedFailed` | through `GetExerciseReferences` | inline `ErrorState` with **Retry** (logged) |
| `settings.storageFailed` (`cause`) | units store | Units section: inline error with **Retry**; screens fall back to `DEFAULT_UNITS` for display (logged) |

### Behaviour the implementations must honour (beyond the TSDoc in the files)

- **Domain (S2-04 to S2-09):** pure, immutable (frozen results, structural sharing in edits), `Result`-returning, 100 % coverage, Stryker ≥ 80 %. Property tests as listed in the ACs (factories add no issues except `emptyBlock`; edit invariants; move up ≡ `moveNode(parent, index − 1)`; flatten counts and durations; estimate total = exact + estimated and monotonic; templates always valid with unique ids; copy shares no id and maps back to an equal tree). Demo routine: 11 steps, 468 / 360 / 108 s, 3 rep-based steps; default Tabata 15 steps, 230 s.
- **One traversal:** `locateNodes` is the only generic walk; `flattenRoutine` is the only expansion; `estimateDuration` reads the step list only. No tree walking in application or presentation except `editor-rows.ts`, which consumes `locateNodes`.
- **Use cases:** one `GetExerciseReferences` call per use-case run (all distinct ids of all routines for `ListRoutines`); missing ids become `{ status: 'unknown' }` in `RoutineExercises` and `routines.unknownExercise` issues; log every `err` at `warn` with its code (`notFound` at `info`). Time from `Clock`, ids from `IdGenerator` (via `NodeIdSource`).
- **SQLite adapter (S2-10):** written against `SqliteDatabase`; `save` = upsert of one row; `delete` returns whether a row was deleted; document v1 as in ADR-005 §4 (explicit unit keys, `kind` discriminant); decoders validate shape and ids (`parse…Id`) and rebuild `Duration` / `Weight` / `Distance` through their factories; any failure → `routines.storageFailed` with the cause. One generated migration `0001_*` for the `routines` and `settings` tables (generate once both schemas exist); migration test from the Sprint 1 state.
- **Settings store:** key `units` in the `settings` table, JSON `{ "weight": "kg", "distance": "metric" }`; unknown values → `settings.storageFailed`.
- **Composition root:** registers every token above (lazy singletons); `RoutineNodeFactoryToken` = `createRoutineNodeFactory(() => resolver.resolve(IdGeneratorToken).next())`; `RoutineTemplateRegistryToken` = `createTemplateRegistry(BUILT_IN_TEMPLATES)`; the routines use cases receive `GetExerciseReferencesToken`'s function. New registration files `src/core/di/routines-registrations.ts` and `settings-registrations.ts` (+ tests), like Sprint 1's.
- **Presentation (ui-dev):**
  - Routes: `app/routines/new.tsx` and `app/routines/[id].tsx` (thin; invalid id → "Routine not found"); the Routines tab renders the list screen.
  - App shell: wrap the root in `GestureHandlerRootView` (`src/core/presentation/app-shell.tsx`, test first).
  - Editor: `useRoutineEditor` holds `routine`, `lastSaved`, `collapsed: ReadonlySet<BlockId>`; dirty = `routine !== lastSaved`; every edit calls one domain function (S2-05); new nodes from `RoutineNodeFactoryToken`, templates from `RoutineTemplateRegistryToken` + `previewTemplate`; exercises picked with `ExercisePicker` (in-screen modal) then `CreateExerciseStep` + `addNode`; header readiness from `CheckRoutine` (debounced), Preview tab from `PreviewRoutine`; "Discard changes?" on leave when dirty.
  - Rows and drops (T8): `editor-rows.ts` builds the row list from `locateNodes` + `collapsed` (node rows with depth, an end-of-block row after each expanded block's children); `resolve-drop.ts` implements ADR-005 §10's rule and is tested exhaustively in Jest, including equality with the button path (drop at index 0 ≡ Move up from index 1; drop on another block's end row ≡ Move to… that block). `ReorderableList` gets `data={[...rows]}` (it wants a mutable array); pressing an expanded block's handle collapses it before the drag starts; a rejected drop re-keys the list. Move up / Move down / Move to… on every row; drag handle label "Reorder '<name>'" with a hint. Jest's FlatList renders only the first rows: use small fixtures or `initialNumToRender` in tests; assert the mounted row count against a named constant for the large fixtures.
  - Units: `useUnitPreferences` (settings presentation, exported) re-reads on focus; conversion with the shared `weightIn` / `distanceIn` and `distanceDisplayUnit`; display ≤ 2 decimals.
  - Labels and texts in exhaustive `Record`s keyed by code / kind (issue codes come with domain messages; only UI-only texts such as "Untitled routine", "Top level", "Block", "(deleted)", "Custom" live in presentation).

### Contract suites (Liskov; fake and real adapter run the same suite)

- `test/contracts/routines/routine-repository.contract.ts` — `describeRoutineRepositoryContract(name, createSubject: () => RoutineReader & RoutineWriter)`: round-trip of generated trees (fast-check, any depth, drafts with invalid values, full-precision targets), replace on same id, `updatedAt` round-trip, list contains every saved routine, delete → `true` then not found, delete unknown → `false`, no orphan data. Run by `InMemoryRoutineStore` (`test/fakes/in-memory-routine-store.ts`) and `SqliteRoutineStore` (fresh `:memory:` database); storage failure cases in the adapter's own test (closed database → `err`, never throws).
- `test/contracts/settings/unit-preferences-store.contract.ts` — `null` before any save, save then load, replace. Run by `InMemoryUnitPreferencesStore` and `SqliteUnitPreferencesStore`.
- `test/contracts/offline-images.contract.ts` — unchanged, still passed by the extended `FakeOfflineImages` (S2-02).

### Phase 2 ownership (non-overlapping)

| Owner | Files (create or change) |
|---|---|
| **core-dev** | `src/shared/domain/{duration,display-text,free-name}.ts` (+ tests); `src/modules/exercises/domain/{comparison-key,duplicate-name}.ts` (+ tests, T6 refactor); `src/modules/exercises/application/{get-exercise-references,exercise-dto-mappers}.ts` (+ tests); `src/modules/exercises/infrastructure/{file-cleanup,expo-photo-store,expo-file-system-image-cache}.ts` (+ tests, S2-03); `test/fakes/fake-offline-images.ts` (+ test) and the two test files `src/modules/exercises/presentation/{offline-images-section,use-offline-images}.test.tsx` (S2-02 only); `src/modules/routines/{domain,application,infrastructure}/**`; `src/modules/settings/{domain,application,infrastructure}/**`; `src/shared/infrastructure/db/migrations/**` (generated); `src/core/di/**`; the **domain/application sections** of `src/modules/{routines,settings,exercises}/index.ts`; new files in `test/fakes/`, `test/builders/` (incl. extending the routine builders and DTO builders `aRoutineListItem()`, `aRoutineCheck()`, `aRoutinePreview()`, `aRoutineExercise()`, `anExerciseReference()`), `test/contracts/routines/`, `test/contracts/settings/`, `test/support/` (SQLite stores) |
| **ui-dev** | `src/shared/ui/**`; `src/core/presentation/app-shell.tsx` (+ test); `src/modules/routines/presentation/**`; `src/modules/settings/presentation/**`; `src/modules/exercises/presentation/**` **except** the two S2-02 test files above (picker, and reusing the library pieces for it); the **presentation sections** of the three `index.ts` files; `app/**`; new harnesses `test/support/routine-*-harness.tsx` |
| **qa-engineer** (Phase 3) | the S2-26 checklist, QA report in this file |
| **architect** | the Phase 1 contract files (signature changes on request), `tooling/**`, `test/setup/**`, `test/toolchain/**`, `package.json` / `package-lock.json`, `app.json`, `jest.config.js`, `eslint.config.js`, ADR-005 |

New dependencies are architect-owned: if Phase 2 needs one, ask first.

**Order inside Phase 2.** core-dev's **first** deliverable unblocks ui-dev and should be small: `durationConstant`, `locateNodes` / `locateNode` (and `validate-routine.ts` switched to it), `createRoutineNodeFactory` with the defaults, the S2-05 edit functions incl. `moveNode` / `moveNodeUp` / `moveNodeDown` / `moveNodeInto` / `listMoveDestinations`, the routine builders extended where needed and the DTO builders above, plus a `SequentialNodeIdSource` (or reuse of `SequentialIdGenerator`) for deterministic factories in tests. ui-dev meanwhile does S2-15 (shared inputs), the `GestureHandlerRootView` shell change, S2-24 (red), presentational rows and the pure `resolve-drop.ts` / `editor-rows.ts` against the `LocatedNode` / `MoveTarget` types. View-model tests stub use cases with plain functions typed as `ListRoutines`, `CheckRoutine`, … and register a node factory over a deterministic id source.

---

## Out of scope for Sprint 2

- Running a routine, the timer engine, cues, logging sets (Sprint 3); scheduling notifications (Sprint 4).
- New step kinds (AMRAP, "rest the remainder of the minute" EMOM, ladders with timers); EMOM uses timed 60 s steps (A9).
- Undo/redo in the editor, duplicating a single block or step, copy/paste between routines.
- Saving own templates or a block as a template; editing a template's parameters after insertion (decision Q3).
- Creating a new exercise from inside the picker (create it in the Exercises tab first).
- Folders, tags, favourites, sorting options, search in the routines list; sharing routines; routine scheduling or reminders.
- Configurable defaults (default rest times, seconds per rep) and the rest of the Settings work (sound/voice toggles, theme) — Sprint 6. Only the units preference is pulled forward (decision Q5).
- Targets for RPE; per-set prefill from history (Sprint 3).
- Backup/export of routines (Sprint 6).

---

## Definition of Done (every story, from `docs/ENGINEERING_STANDARDS.md` §6)

1. Meets all acceptance criteria in this file.
2. Respects the layer and module boundaries; `npm run lint` (including boundary rules) passes.
3. Developed with TDD (§4.1); `npx tsc --noEmit` and `npm test -- --coverage` pass with all per-layer coverage thresholds met.
4. No duplicated business logic; new extension points documented.
5. Architect design review done; significant decisions recorded as ADRs in `docs/adr/`.
6. Runs in Expo Go on Android.

For this sprint, item 6 means: the feature works in Expo Go **and** in the release APK built by the Sprint 0.5 pipeline, including an in-app update from the Sprint 1 build that keeps all exercises. Item 4 specifically means: one flattening (S2-01), one place for defaults (S2-04), validation only in `validateRoutine` (S0-22), search only in `exercises` (S2-12), one reorder rule (the S2-05 `move`, used by buttons and drag-and-drop alike, S2-19).

In addition, each agent report includes TDD evidence: the tests written first, confirmed to have been seen failing before the implementation (§4.1).

---

## Decisions

The user answered Q1–Q6 on **2026-11-22**: Q1 (a), Q2 (a), Q3 (a), Q5 (a), Q6 (a) as recommended; **Q4 changed from the recommendation**: drag-and-drop reordering is in Sprint 2, and the Move up / Move down / "Move to…" buttons stay as the accessible fallback. Recorded as decisions D1–D6 below (they replace the former assumptions A13–A18).

Already settled by `PLAN.md` (not asked): routines live in the existing **Routines** tab (PLAN §3 tab list; the editor is a stack screen); drafts can be saved, full validation is required before a workout (PLAN §3, sprint-0 decision 4).

### PO assumptions (change on request; not changes to `PLAN.md`)

- **A1** — English UI, as in Sprint 1.
- **A2** — The root block is not shown as a block: its rounds stay 1 and its rest 0; to repeat a whole routine, wrap it in a block.
- **A3** — Routine name: optional for drafts ("Untitled routine" shown), at most 80 characters, trimmed; not unique. Notes optional, at most 2 000 characters. Block labels optional, at most 40 characters.
- **A4** — The routines list is ordered by last updated, newest first.
- **A5** — Defaults: new block 3 rounds, 0 s rest between rounds; new rest 60 s; new timed set 30 s work; new set 0 s rest after (Sprint 6 adds configurable defaults); mode `timed` only for exercises that track time but not reps, otherwise `reps` "until done"; a new set copies the previous one.
- **A6** — Display rounding: weights and distances shown with at most 2 decimals, trailing zeros dropped; metric distances below 1 km in m, otherwise km; durations as `m:ss` (hours as `h:mm:ss`).
- **A7** — The preview (step list and total) is shown only for Ready routines; a Draft shows its problems instead. This keeps the shared flattening on validated routines (ADR-002) — the architect may propose flattening drafts in S2-01 if it stays one function.
- **A8** — Rests between rounds are not emitted after the last round (ADR-002), so the default Tabata lasts 3 min 50 s, not 4 min.
- **A9** — EMOM is expressed with existing node kinds: each minute is a timed 60 s step that carries the reps target; the user does the reps and rests for the remainder of the minute while the timer counts down.
- **A10** — Deleting a routine is a hard delete (no sessions exist yet; Sprint 4 sessions will store their own snapshot of the routine, PLAN §3).
- **A11** — Collapsed/expanded state is editor-only and not persisted.
- **A12** — Targets for metrics an exercise no longer tracks are kept and shown with a hint, never silently deleted.

### User decisions (2026-11-22)

- **D1 (Q1 = a, confirms A13)** — Duration estimate: rep-based sets count 3 s per target rep, "until done" sets 30 s; the total is labelled "about" and the estimated part is shown separately (S2-07).
- **D2 (Q2 = a, confirms A14)** — A routine step whose exercise is later archived keeps working: the routine stays Ready and playable, the step shows the name with "(deleted)" and offers **Change exercise**; the picker never offers archived exercises (S2-12, S2-13, S2-20).
- **D3 (Q3 = a, confirms A15)** — Templates ask for their parameters only at insertion and then become ordinary, fully editable blocks with no link to the template; no re-generation (S2-08, S2-22).
- **D4 (Q4, changed; replaces A16)** — **Drag-and-drop reordering is in Sprint 2.** Drag handles reorder nodes within their parent block; dragging into / out of nested blocks is offered if the architect finds it feasible in Expo Go (T8). The **Move up / Move down / Move to…** buttons stay as the accessible fallback, and "Move to…" is the guaranteed way to move between blocks. Button behaviour is covered by Jest; drag gestures are verified on the phone (S2-26, **(device)**). Gesture code is thin: a drop resolves to the same S2-05 domain `move` (no second reorder rule). The architect chooses the library in Phase 1 (must work in Expo Go, e.g. react-native-gesture-handler + reanimated already bundled with Expo, or a draggable-list library) (S2-05, S2-19, S2-27).
- **D5 (Q5 = a, confirms A17)** — A minimal **Units** preference (kg/lb, metric/imperial distance; default kg and metric) is pulled forward from Sprint 6 into Settings in this sprint (S2-14).
- **D6 (Q6 = a, confirms A18)** — The editor saves explicitly with **Save** (drafts any time) and asks "Discard changes?" when leaving with unsaved changes, like the Sprint 1 form; no autosave (S2-11, S2-17).

## User actions needed

- At the end of the sprint: run the S2-26 checklist on the phone, and say whether QA may run Stryker (S2-25).
- Still open from Sprint 1: the S1-26 phone checklist (then ADR-004 → Accepted) and the credit links decision (see `BACKLOG.md`).

## Open questions

For the user: none open. Answered on 2026-11-22 (details in "Decisions"):

1. **Q1 — Rep-based sets in the total duration:** (a) estimate 3 s per rep, 30 s per "until done" set (D1).
2. **Q2 — Exercise archived after it is used in a routine:** (a) step stays, marked "(deleted)", routine stays Ready (D2).
3. **Q3 — Template parameters after insertion:** (a) plain blocks, no re-generation (D3).
4. **Q4 — Reordering:** **changed from the recommendation**: drag-and-drop in Sprint 2, plus Move up / Move down / "Move to…" buttons as the accessible fallback (D4).
5. **Q5 — Units for weight and distance targets:** (a) minimal Units preference in Settings this sprint (D5).
6. **Q6 — Save or autosave:** (a) explicit Save + "Discard changes?" (D6).

For the architect (Phase 1, technical; not for the user):

- **T1 (S2-01) —** Where flattening lives so that the Sprint 2 preview and the Sprint 3 timer engine use **the same** code (DRY): next to the Composite in `routines/domain`, published as a `WorkoutPlan`/step-list DTO through a routines use case (ADR-002's preference), or in `workout` with `routines` depending on it (check the module dependency direction: `workout` will depend on `routines`, so `routines` must not depend on `workout`). Also: does it accept only `ValidatedRoutine` (A7) or drafts too?
- **T2 —** Where the duration estimate's constants live and whether the estimate is part of the step list type or a separate pure function over it (S2-07 requires it to be computed from the step list).
- **T3 —** How `routines` reads exercises: a `routines` port (e.g. `ExerciseCatalog`) with an adapter over the `exercises` public use cases, or direct use of `exercises` use cases in `routines/application`; whether the picker is a `routines` screen over `FindExercises` or a reusable component exported by `exercises`; the `exercises` public API addition for resolving names + tracked metrics **including archived** exercises (`ExerciseListItem` has no tracked metrics; `GetExerciseDetails` returns `notFound` for archived ones).
- **T4 —** Storage of the tree: one row per routine with a versioned JSON document vs node tables; how future node kinds (AMRAP) and the Sprint 6 backup format stay compatible; whether list summaries need extra columns.
- **T5 —** Units preference (Q5): placement in `settings` (domain value object for the preference, port, storage table or key-value store), how `routines` presentation reads it, and how it stays the single source for Sprint 3–6.
- **T6 —** "(copy)" naming for duplicated routines vs exercises' `suggestDuplicateName` "(custom n)": second occurrence of the same rule; duplicate once or extract to `shared/domain` now (rule of three).
- **T7 —** Editor state: a view-model hook holding the in-memory routine and applying S2-05 edits (MVVM), or a Zustand store; how unsaved-change detection works; whether edits are Command objects (would also give undo later) or plain function calls (YAGNI while undo is out of scope).
- **T8 (D4, S2-19) —** Drag-and-drop library and approach: it must work in **Expo Go** and the release APK (e.g. react-native-gesture-handler + reanimated, already bundled with Expo, or a draggable-list library compatible with them; check `npx expo-doctor` and the Expo Go SDK version). Decide whether dragging into / out of nested blocks is feasible (e.g. one flattened, indented draggable list vs one draggable list per block) or whether drag reorders only within a parent and "Move to…" covers moves between blocks. Define how a drop is translated into (node id, target parent id, index) for the S2-05 `move`, so the gesture layer stays thin and testable in Jest without the gesture itself; how drop targets exclude the dragged block and its descendants; and the impact on editor performance with the large-routine fixture. Record the result in ADR-005 (S2-27).

### Architect rulings on S2-01 and T1–T8 (Phase 1, 2026-11-22; rationale in ADR-005)

- **S2-01 / T1 — Flattening lives in `routines/domain`,** next to the Composite: `flattenRoutine(routine: ValidatedRoutine): StepList` (`flatten-routine.ts`), output type `PlannedStep[]` in `step-list.ts` (path, rounds per repeating enclosing block, set number, kind, duration or reps target, exercise reference, rest origin). **Validated routines only** (A7 stands: drafts show problems, no partial list). Sprint 3: `workout → routines` (never the reverse); a routines use case returns the step list of a ready routine and the workout application maps each `PlannedStep` 1:1 to its engine step, so there is no second traversal. Rest rules made precise: a rest generated from a set is dropped when nothing follows it; standalone rests are always emitted; no rest after a block's last round. Recorded in ADR-005 §1–2 (amends ADR-001 §2 and ADR-002 §2).
- **T2 — Estimate is a separate pure function** `estimateDuration(steps: StepList): DurationEstimate` with `ESTIMATED_SECONDS_PER_REP = 3` and `ESTIMATED_UNTIL_DONE_DURATION = 30 s` in the same domain file; not part of the step list (the timer does not need it).
- **T3 — Exercises through a public use case:** `exercises` gains `GetExerciseReferences(ids)` (name, tracked metrics, custom, archived; archived included; unknown ids absent; each distinct id read once). `routines` application depends on that function type directly (no routines-owned port yet: it would only rename the same shape). **`TrackedMetric` moved to the shared kernel** (done in Phase 1; exercises re-exports it) because the routines domain needs it for the default mode. The **picker is a reusable `ExercisePicker` exported by `exercises` presentation** (the library's own search, filters, rows and states), shown as an in-screen modal of the editor; picking calls the routines use case `CreateExerciseStep`.
- **T4 — One row per routine with a versioned JSON document** (`routines` table: id, name, notes, document, document_version = 1, updated_at). The reader returns whole routines for the list (status and estimate need the trees; stored summary columns would go stale), so S2-10's "lightweight summary" is waived. Future node kinds = a new document version with chained upgraders (also the Sprint 6 backup format). One generated migration `0001_*` with the settings table.
- **T5 — Units in `settings`:** domain `UnitPreferences` + `DEFAULT_UNITS` + distance display/input rules; port `UnitPreferencesStore` over a `settings` key-value table (key `units`); use cases `GetUnitPreferences` / `SetUnitPreferences`; other modules use `@modules/settings` only (`useUnitPreferences` hook for screens, re-read on focus). Display rounding is presentation.
- **T6 — Extract now, not duplicate:** the copy name would copy `normaliseDisplayText`, `characterCount` and the first-free loop from `exercises` into `routines`, which is cross-module copy-paste (forbidden, STANDARDS §5), not an in-module duplicate the rule of three tolerates. They move to `shared/domain/display-text.ts` and `free-name.ts` (`firstFreeName`); `suggestDuplicateName` and the new `suggestCopyName` are thin callers. Routine names compare by normalised text ignoring case (`comparisonKey` stays in exercises).
- **T7 — MVVM hook, no Zustand, no Commands:** `useRoutineEditor` holds the in-memory routine, the last saved routine and the collapse set; each edit is one pure domain call (S2-05); dirty = `routine !== lastSaved` (edits share structure; no-op edits return the same object). Node factory and template registry come from DI tokens. Commands only if undo is added later.
- **T8 — `react-native-reorderable-list` on the Expo-bundled Gesture Handler 3.3 / Reanimated 4.7 / Worklets 0.13** (JS-only library: works in Expo Go and the release APK; installed in one `npx expo install`; `expo-doctor` 20/20; renders in Jest with the setup in `test/setup/`). **One flattened, virtualised list** of rows (node rows indented by depth + an end-of-block row per expanded block), so **dragging into and out of nested blocks is offered**. Dragging an expanded block collapses it on grab, so it moves with its children and its descendants are never drop targets (fallback if the phone check fails: blocks drag only while collapsed). A pure presentation function `resolveDrop` turns the row order into `(nodeId, parentId, index after removal)` and the view model calls the domain `moveNode`; Move up / Move down / Move to… use the same `moveNode`. Rejected: a hand-written gesture list, `react-native-draggable-flatlist` (unmaintained since 2025), `react-native-sortables` (not virtualised), one list per block (no cross-list moves).
- **PO assumptions:** A1–A12 stand. A3's block-label limit (40) is enforced by `updateBlock` (`routines.labelTooLong`) and the input; name/notes limits at save (`routines.invalidDetails`). The proposed code `templates.invalidParameters` becomes **`routines.invalidTemplateParameters`** (codes are prefixed with the module, `DomainError` convention); S2-11's "Untitled routine" is a presentation text (the DTO carries the stored name). "Number of exercises" (S2-11, S2-16) = number of exercise steps in the tree, not multiplied by rounds.

### Phase 1 record (architect, 2026-11-22)

- **Done:** S2-01, T1–T8 rulings (above); Interfaces section and contract files; ADR-005 drafted (Proposed); `TrackedMetric` moved to `src/shared/domain/` (exercises re-exports it; its tests moved unchanged); BACKLOG "decide where `flatten` lives" marked resolved.
- **Dependencies:** `react-native-gesture-handler` ~3.3.0, `react-native-reanimated` 4.7.1, `react-native-worklets` 0.13.0 (all SDK 58 bundled versions), `react-native-reorderable-list` ^0.18.3 (JS only), in one `npx expo install`; `npx expo-doctor` 20/20.
- **Test tooling:** Jest `app` project uses `react-native-reanimated/jest/resolver` and `test/setup/gesture-and-animation.ts`; `test/toolchain/drag-and-drop-modules.test.tsx` (seen failing before the setup existed: first "loadUnpackersWithCode" from the native Worklets module, then an asynchronous Gesture Handler UI-runtime error; green after the resolver and setup). Boundary tests added for the three drag-and-drop packages (forbidden in domain/application, allowed in presentation; the existing `react-native-*` rule already enforced it).

## Architect design review (close-out, 2026-12-04)

Scope: all Sprint 2 Phase 2 code in the working tree (`src/modules/routines/**`, `src/modules/settings/**`, the `exercises` additions for S2-02, S2-03, S2-12 and S2-21, `src/shared/{domain,infrastructure,ui}` additions, `src/core/di/{routines,settings}-registrations.ts`, `app/routines/**`, `test/{fakes,builders,contracts,support}` additions). Checked: layering and module boundaries, the DRY rules of the Definition of Done, SOLID, pattern naming, the Interfaces contract against the implementation, TODOs, typing and test quality.

**Verdict:** approved with the fixes below. No layer violation, `any`, cast, `@ts-ignore`, `eslint-disable`, disabled test or TODO was found. Business rules sit in the domain; the view models call one domain function or use case per action.

### What was checked and holds

- **Dependency direction.** `workout` imports nothing yet; nothing imports `workout`. `routines` → `exercises` only through `@modules/exercises` (application: `GetExerciseReferences`, `ExerciseReference`, `ExerciseLibraryError` types; presentation: `ExercisePicker`). `routines` → `settings` only through `@modules/settings`, from presentation only (`useUnitPreferences`, `distanceDisplayUnit`, `distanceInputUnits`). Deep imports into module internals exist only in `src/core/di` (composition root, allowed). `npm run lint` (boundaries, `import/no-cycle`) passes.
- **One flattening:** `flattenRoutine` (`routines/domain/flatten-routine.ts`); its callers are `inspectRoutine` (application, shared by Save / Check / Preview / List) and `previewTemplate` (domain). `estimateDuration` reads only the step list.
- **One place for defaults:** the `DEFAULT_*` constants and `defaultExerciseSet` in `routine-node-factory.ts`; `addSet` and `setExerciseMode` reuse them. Template parameters have their own `*_DEFAULTS` by design (S2-08).
- **Validation only in `validateRoutine`** (S0-22). `checkReadiness` adds only the cross-module "unknown exercise" issue. Template parameter rules (S2-08), the block label limit (`updateBlock`, ruling A3) and the name/notes limits (`normaliseRoutineDetails`) are the separate rules the Phase 1 contract assigned to them. The UI checks nothing itself (it only disables **Remove set** on the only set, which the domain also refuses).
- **One reorder rule:** `useRoutineTree.drop` → `resolveDrop` (pure, rows only) → domain `moveNode`; `moveUp` / `moveDown` / `moveInto` → `moveNodeUp` / `moveNodeDown` / `moveNodeInto` → `moveNode`. `resolve-drop.test.ts` proves drop ≡ button for both equivalences of the Interfaces section; `routine-edits.properties.test.ts` proves up/down ≡ `moveNode(index ∓ 1)`.
- **One traversal:** `locateNodes` everywhere: validation, edits, "Move to…", readiness, counts, editor rows (`editor-rows.ts`, the allowed presentation consumer). The recursion in `infrastructure/routine-document.ts` is the Data Mapper's structural mapping of the stored document, not a business walk (recorded in ADR-005 §13).
- **Interfaces contract:** no Phase 1 signature was changed. The additions are listed in ADR-005 §13 (e.g. `defaultExerciseSet`, `scaleDuration`, the internal `routine-moves.ts` / `tree-rewrite.ts` split re-exported through `routine-edits.ts`, `routine-inspection.ts`).
- **Patterns named in code:** Factory (`createRoutineNodeFactory`, each template), Registry (`createTemplateRegistry`, `DISTANCE_UNITS_BY_SYSTEM`), Iterator (`locateNodes`), Visitor-like expansion (`flattenRoutine`), Repository + Data Mapper (ports, `routine-document.ts`, `routine-row-mapper.ts`, the settings mapper), MVVM (`useRoutineEditor`, `useRoutineTree`, `useRoutineList`, `useTemplateForm`).
- **Tests:** contract suites `describeRoutineRepositoryContract` (fast-check round-trip of any tree, drafts, full precision; run by `InMemoryRoutineStore` and `SqliteRoutineStore`) and the unit-preferences store contract (in-memory and SQLite); storage failures in the adapters' own tests; property tests for flatten (5), edits (4), estimate, factory, templates, copy and the iterator; the S2-24 demo acceptance test; behaviour-named tests on builders and fakes, no snapshot-only or assertion-less tests. Coverage: `routines` and `settings` domain and application 100 %.
- **TDD evidence** cannot be re-checked from a working tree. The test shapes are consistent with test-first (acceptance test, fakes instead of mocks, one behaviour per test). The Phase 2 records with the agents' red-first evidence are not in this file yet; the main session should add them from the agents' reports.

### Findings

| # | Finding (file:line before the fix) | Resolution |
|---|---|---|
| 1 | Three identical `runStorage` try/catch wrappers: `exercises/infrastructure/sqlite-storage.ts`, `routines/infrastructure/sqlite-routine-store.ts`, `settings/infrastructure/sqlite-unit-preferences-store.ts`. | **Fixed** (main session, TDD): shared `runStorageOperation` in `src/shared/infrastructure/db/storage-operation.ts`; `storage-operation.test.ts` seen red first (module missing), then green. The three adapters delegate to it. |
| 2 | Three copies of the failure-logging helper `logged`, differing only in which codes log at `info` or not at all: `exercises/application/library-use-case-support.ts:31`, `routines/application/routine-use-case-support.ts:17`, `settings/application/settings-use-case-support.ts:6`. | **Fixed** (TDD): `createOutcomeLogger(policy)` in `src/shared/application/outcome-logging.ts` (Factory). Each module keeps a one-line `logged` with its policy. |
| 3 | `isDuration` written twice, both by inspecting the `Duration` representation (`'milliseconds' in value`): `routines/domain/templates/template-parameters.ts:76,93` and `routines/presentation/use-template-form.ts:39`. | **Fixed** (TDD): one validating, exported `isDuration(value: unknown)` in `src/shared/domain/duration.ts` (merged with the former private brand check there). No code outside `duration.ts` reads `.milliseconds` any more. |
| 4 | The rule "a duration longer than zero is played" written four times: `validate-routine.ts:57`, `flatten-routine.ts:37`, `template-parameters.ts:82`, `presentation/node-texts.ts:73`. | **Fixed** (TDD): `isPositiveDuration` in `src/shared/domain/duration.ts`; the four callers use it. |
| 5 | Pluralised count text three times: `routines/presentation/routine-texts.ts:15`, `routines/presentation/node-texts.ts:21`, `exercises/presentation/library-texts.ts:7`. | **Fixed** (TDD): `countText(count, singular, pluralForm?)` in `src/shared/ui/count-text.ts`, exported from `@shared/ui`. |
| 6 | The "<name> (deleted)" display rule (decision Q2) twice in routines presentation: `node-texts.ts:45` and `preview-texts.ts:54`. | **Fixed** (refactor under green tests): `exerciseDisplayName` in `node-texts.ts`, used by both. |
| 7 | `routines/presentation/routine-editor-screen.tsx` (`notFound()` above `StoredRoutineEditor`): presentation built its own `routines.notFound` error and fed it through the loader for an invalid link. | **Fixed** (refactor under the existing test "says Routine not found for a link whose id is not valid, without reading"): an invalid id renders "Routine not found" directly; `StoredRoutineEditor` now takes a `RoutineId`. |
| 8 | `routines/presentation/use-routine-tree.ts:74–75, 159–167`: `insertBlock` duplicated `insertNode`; `insertNode` was typed `Routine['root']['children'][number]` instead of `RoutineNode`; `Result` literals built by hand instead of `ok(…)`. | **Fixed** (refactor): one `insertNode(parentId, node: RoutineNode)`, `ok(…)`. |
| 9 | `routines/presentation/exercise-sets.tsx:48–52, 71–119, 174–177`: the "optional input → value object, ignore invalid" conversion written out four times; `trackedMetrics` typed as `Parameters<typeof setFields>[1]`. | **Fixed** (refactor under the step-editor tests): one `withInput` helper; `readonly TrackedMetric[]`. |
| 10 | ADR-005 §10 says editor rows are memoised by node identity; they are not: `routine-editor-view.tsx:136` builds the row context on every render and `EditorRowView` is not memoised, so every mounted row (at most `MAX_MOUNTED_EDITOR_ROWS` = 40) re-renders on each edit or keystroke. | **ADR corrected; carry-over B2-1** (decided by the S2-26 large-routine step): if the editor lags, split the row context into stable actions and data and memoise the row. |
| 11 | Files above the 250-line aim: tests `routine-edits.test.ts` (386), `use-routine-editor.test.tsx` (372), `test/support/routine-app-harness.tsx` (370), `routine-editor-screen.test.tsx` (298), `test/builders/routine-dtos.builder.ts` (285), `routine-editor-steps.test.tsx` (280), `routine-editor-blocks.test.tsx` (270), `routine-moves.test.ts` (262); production `routine-edits.ts` (253). | **Accepted** for `routine-edits.ts` (about 80 lines are the TSDoc contract). **Carry-over B2-2:** split the test files by behaviour group the next time each changes (as B05-3). |
| 12 | `exercises/application/get-exercise-references.ts`: one `findById` per distinct id (N small synchronous queries per list). | **Accepted** (tens of exercises, local SQLite). **Carry-over B2-3:** a batch reader method only if the list takes > 300 ms on the phone (the ADR-005 §4 threshold). |
| 13 | Unsaved-changes guard (`usePreventRemove` + "Discard changes?") in two places with different exit flows: `exercises/presentation/exercise-form-editor.tsx:116`, `routines/presentation/routine-editor-view.tsx:61`. | **Accepted** (two occurrences). **Carry-over B2-4:** extract a shared `useUnsavedChangesGuard` into `shared/ui` with the third form. |
| 14 | Path-prefix comparison in the domain (`routine-moves.ts:25` `isWithin`) and in presentation (`editor-rows.ts:86–90` `samePath` / `isPrefixOf`). | **Accepted** (two occurrences, different layers); export a domain path helper at the third. |
| 15 | Type-only import cycles inside `routines/domain` (`routine-edits` ↔ `routine-moves` / `tree-rewrite`; `routine-templates` ↔ `templates/*`). | **Accepted:** types only, the runtime graph is acyclic, `import/no-cycle` passes. |
| 16 | The module dependency direction is enforced only indirectly (public-API rule + `import/no-cycle`); nothing forbids, e.g., `exercises` → `routines` while no cycle exists. | **Carry-over B2-5** (architect, before Sprint 3 adds `workout → routines`): an explicit module dependency allowlist in `tooling/eslint/boundary-policies.js`, with boundary tests. |
| 17 | `routines/domain/routine-copy.ts:39`: `nodes.routine()` creates a root block only to take the routine id, so one id is drawn and thrown away. | **Accepted** (harmless with UUIDs). |
| 18 | `routines/presentation/use-template-form.ts:121–122`: `previewTemplate` (validate + flatten + estimate) runs on every render. | **Accepted** (one small block); memoise if the form ever lags. |
| 19 | `routines/presentation/routine-editor-view.tsx` (244 lines) holds seven pieces of dialog state next to the list wiring. | **Accepted** (under 250 lines, behaviour in the view models). **Carry-over B2-6:** move the dialog state into a `useEditorDialogs` view model when the editor next grows. |
| 20 | Phase 2 records (with TDD evidence) and the Phase 3 QA report are missing from this file. | **Carry-over B2-7:** main session adds the Phase 2 records from the agents' reports; QA writes the Phase 3 report and the S2-26 checklist. |
| 21 | 19 Phase 2 files were not Prettier-formatted (e.g. `routines/infrastructure/routine-document.ts`, `settings/application/set-unit-preferences.ts`, `exercises/application/get-exercise-references.ts`, `test/support/sprint-one-database.ts`); CI runs `npm run format:check` before a release, so the next push would have failed. | **Fixed:** `prettier --write` on exactly those files (formatting only); `npm run format:check` passes. |

### TDD evidence for the review fixes

- #2: `src/shared/application/outcome-logging.test.ts` written first and run: red ("Cannot find module './outcome-logging'"), then green (4 tests). The three module helpers were then reduced to a policy under the 273 green application tests of the three modules.
- #3: `isDuration` tests added to `src/shared/domain/duration.test.ts` first: red (7 failures, "isDuration is not a function"), then green; two more cases (negative, NaN) added for the merged validating guard, then the two callers switched under the green template tests (51).
- #4: `isPositiveDuration` tests added first: red (2 failures, "isPositiveDuration is not a function"), then green; the four callers refactored under the green routines and shared suites (99 suites, 981 tests).
- #5: `src/shared/ui/count-text.test.ts` written first: red (module missing), then green (5 tests); the three callers refactored under the green presentation suites.
- #6 to #9: pure refactors (no behaviour change) under the existing green tests of the routines presentation (157 tests), as §4.1's refactor step.

### Gate results (real output, after the review fixes)

- `npx tsc --noEmit`: exit 0, no errors.
- `npm run lint` (includes the boundary rules): exit 0, no warnings.
- `npm run format:check` (a CI gate): exit 0.
- `npm test -- --coverage --maxWorkers=2`: 282 / 282 suites, 2978 / 2978 tests passed; all files 99.69 % statements, 97.81 % branches, 99.88 % functions, 99.94 % lines; every per-layer threshold met (exit 0).
- Stryker (S2-25): run on 2026-12-04 with the user's approval: 91.92 %, logic survivors killed (96.95 % on the changed files); see "Mutation testing".

### Remaining user actions

1. Run the S2-26 phone checklist ("Phase 3 — QA report" → "Phone checklist (S2-26)", Expo Go and release APK); ADR-005 then moves to Accepted (with the §10 fallback decided by the drag-and-drop steps and B2-1 by the large-routine step).
2. Decide whether QA may run Stryker on `routines/domain` (S2-25) and the pending `exercises/domain` run.

## Phase 3 — QA report

QA engineer, 2026-12-04, on the uncommitted working tree after the architect's close-out (base commit `a7d3efc`). Scope: the three QA jobs only (criterion check, mutation testing, phone checklist). QA did not run the gates (QA role rule: the devs and the main session run them); the latest real results are the architect's, under "Gate results" above. This report changes only Markdown, which Prettier ignores (`.prettierignore`), so those results still hold. No production code or test was changed.

**Legend.** **pass** = proven by the cited test (file:line) or file. **fail** = not met (see Bugs). **phone only** = needs the reference phone; where part of the criterion is automated, the passing test is cited too. **pending** = waiting for a user decision or record. Paths: `RD/` = `src/modules/routines/domain/`, `RA/` = `src/modules/routines/application/`, `RI/` = `src/modules/routines/infrastructure/`, `RP/` = `src/modules/routines/presentation/`, `SD/` = `src/modules/settings/`, `UI/` = `src/shared/ui/`, `EX/` = `src/modules/exercises/`, `TC/` = `test/contracts/`, `TF/` = `test/fakes/`. ACs are numbered in the order of their bullets in the story.

### Acceptance criteria

| AC | Status | Evidence |
|---|---|---|
| S2-01.1 decision recorded, function and types named | pass | ADR-005 §1–2; "Architect rulings" S2-01 / T1; Interfaces "Step list (S2-01)" |
| S2-01.2 timer can reuse it; no second flatten | pass | QA grep: `flattenRoutine` is defined once (`RD/flatten-routine.ts:23`) and called only by `RA/routine-inspection.ts:57` and `RD/routine-templates.ts:183`; nothing imports `workout` |
| S2-01.3 step list carries path, rounds, set, kind, duration / reps, exercise | pass | `RD/step-list.ts` (`PlannedTimedWork`, `PlannedRepsWork`, `PlannedRest`); `RD/flatten-routine.test.ts:199`, `:215` |
| S2-01.4 BACKLOG item marked done | pass | `BACKLOG.md:139` |
| S2-02.1 fake: estimate failure and pending, own test | pass | `TF/fake-offline-images.test.ts:38`, `:47`, `:60`, `:78` |
| S2-02.2 fake still passes the unchanged contract | pass | `TF/fake-offline-images.test.ts` runs `TC/offline-images.contract.ts`; `git diff` of the contract is empty |
| S2-02.3 section tests use the controls, no ad-hoc stubs | pass | `EX/presentation/offline-images-section.test.tsx:36` (`holdEstimate`), `:45` (`failEstimateWith` / `recoverEstimate`); `EX/presentation/use-offline-images.test.tsx:39` |
| S2-03.1 one `removeFileQuietly`, no other copy | pass | QA grep for `Quietly` in `src/` and `test/`: one definition `EX/infrastructure/file-cleanup.ts:9`, used by `expo-file-system-image-cache.ts:81`, `:85` and `expo-photo-store.ts:49`, `:50` |
| S2-03.2 contract suites unchanged and green, infra ≥ 90 % | pass | `git diff` of `TC/exercises/` is empty; coverage thresholds met (architect gates 2026-12-04) |
| S2-04.1 new block defaults | pass | `RD/routine-node-factory.test.ts:89`, `:38` |
| S2-04.2 new rest 60 s | pass | `RD/routine-node-factory.test.ts:116` |
| S2-04.3 timed vs reps default mode and set | pass | `RD/routine-node-factory.test.ts:47`, `:123`, `:133`; `RA/create-exercise-step.test.ts:27`, `:34` |
| S2-04.4 new set copies the last set | pass | `RD/routine-edits.test.ts:277` |
| S2-04.5 property: only `emptyBlock` can appear | pass | `RD/routine-node-factory.test.ts:176`, `:188` |
| S2-04.6 named Factory, reused by templates and editor | pass | `RD/routine-node-factory.ts` (TSDoc "Factory"); templates build with `factory.block` / `factory.exerciseStepWith` (`RD/templates/tabata.ts:46`, `emom.ts:54`, `superset.ts:68`, `pyramid.ts:106`); editor uses `RoutineNodeFactoryToken` (`RP/use-routine-tree.ts`); `addSet` / `setExerciseMode` reuse the defaults (`RD/routine-edits.ts:20`) |
| S2-05.1 add: last child, immutable, structural sharing | pass | `RD/routine-edits.test.ts:54`, `:60`, `:66`, `:81` |
| S2-05.2 update only that node; unknown id `nodeNotFound` | pass | `RD/routine-edits.test.ts:134`, `:198`, `:212`, `:233`, `:330`, `:89`, `:186`, `:204`, `:224` |
| S2-05.3 remove subtree; root refused | pass | `RD/routine-edits.test.ts:104`, `:120` |
| S2-05.4 up / down swap; ends unchanged | pass | `RD/routine-moves.test.ts:149`, `:172` |
| S2-05.5 "Move to…" end of block; into itself `invalidMove` | pass | `RD/routine-moves.test.ts:198`, `:212` |
| S2-05.6 `moveNode` at index; invalid targets and indices; one rule | pass | `RD/routine-moves.test.ts:30`, `:45`, `:53`, `:71`, `:102`, `:121`; `RD/routine-edits.properties.test.ts:140`, `:154` |
| S2-05.7 invalid values stored, reported by `validateRoutine` only | pass | `RD/routine-edits.test.ts:167`; `RD/validate-routine.test.ts:99` |
| S2-05.8 property invariants | pass | `RD/routine-edits.properties.test.ts:102`, `:126` |
| S2-06.1 rounds per enclosing block; between-rounds rest | pass | `RD/flatten-routine.test.ts:46`, `:85` |
| S2-06.2 one work step per set, rest after, none at the end | pass | `RD/flatten-routine.test.ts:108`, `:132`, `:147` |
| S2-06.3 timed: duration (+ reps); reps: target or until done | pass | `RD/flatten-routine.test.ts:165`, `:181` |
| S2-06.4 standalone rest; 0 s rest never flattened | pass | `RD/flatten-routine.test.ts:132`; only `ValidatedRoutine` accepted (`RD/validate-routine.test.ts:72`, `:178`) |
| S2-06.5 origin of every step | pass | `RD/flatten-routine.test.ts:199`, `:215` |
| S2-06.6 demo routine → the 11 steps | pass | `RD/flatten-routine.test.ts:30` |
| S2-06.7 ADR-002 properties | pass | `RD/flatten-routine.properties.test.ts:64`, `:74`, `:85`, `:98`, `:108` |
| S2-06.8 `routines/domain` coverage 100 % | pass | domain threshold in `tooling/jest/coverage-policy.js`; met in the architect gates 2026-12-04 |
| S2-07.1 computed from the step list only | pass | `estimateDuration(steps: StepList)` in `RD/duration-estimate.ts`; `RD/duration-estimate.test.ts:36` |
| S2-07.2 3 s per rep, 30 s until done | pass | `RD/duration-estimate.test.ts:31`, `:62` |
| S2-07.3 total, exact, estimated, rep-based count | pass | `RD/duration-estimate.test.ts:36` |
| S2-07.4 only timed → estimated 0 | pass | `RD/duration-estimate.test.ts:45` |
| S2-07.5 demo: 468 / 360 / 108 / 3 | pass | `RD/duration-estimate.test.ts:36` |
| S2-07.6 properties | pass | `RD/duration-estimate.test.ts:90`, `:103` |
| S2-08.1 Tabata | pass | `RD/templates/tabata.test.ts:33`, `:48` |
| S2-08.2 EMOM | pass | `RD/templates/emom.test.ts:38`, `:66` |
| S2-08.3 Superset | pass | `RD/templates/superset.test.ts:36`, `:51` |
| S2-08.4 Pyramid (down, back again, upwards) | pass | `RD/templates/pyramid.test.ts:37`, `:52`, `:58`, `:64` |
| S2-08.5 invalid parameters: every issue, no node | pass | `tabata.test.ts:69`, `emom.test.ts:74`, `superset.test.ts:55`, `pyramid.test.ts:78`, `:84`; `RD/templates/template-parameters.test.ts:160`; `RD/routine-templates.test.ts:179` |
| S2-08.6 template block can be renamed | pass | `RD/routine-templates.test.ts:117` |
| S2-08.7 property: valid params validate, unique ids | pass | `RD/routine-templates.test.ts:159` |
| S2-09.1 deep copy, new ids (property) | pass | `RD/routine-copy.test.ts:29`, `:40`, `:61` |
| S2-09.2 "(copy)", "(copy n)", ≤ 80 characters | pass | `RD/routine-copy.test.ts:74`, `:78`, `:92`; `RA/duplicate-routine.test.ts:45`; shared rule `src/shared/domain/free-name.test.ts:20` |
| S2-09.3 draft copied as an equal draft | pass | `RD/routine-copy.test.ts:48` |
| S2-10.1 one contract suite, fake and SQLite | pass | `TC/routines/routine-repository.contract.ts`, run by `TF/in-memory-routine-store.test.ts:10` and `RI/sqlite-routine-store.test.ts:19` |
| S2-10.2 exact round-trip, any tree, drafts, full precision | pass | `TC/routines/routine-repository.contract.ts:76`, `:86`; `RI/routine-document.test.ts:46`, `:101`, `:112` |
| S2-10.3 new migration; Sprint 1 DB upgrades in one transaction | pass | `RI/routines-migration.test.ts:35`, `:42`, `:52`; the `0000_*` migration is unchanged in `git status` |
| S2-10.4 list summary; last updated from `Clock` | pass | "lightweight summary" waived by ruling T4; `Clock` time: `RA/save-routine.test.ts:32`, `TC/routines/routine-repository.contract.ts:63` |
| S2-10.5 hard delete, no orphans | pass | `TC/routines/routine-repository.contract.ts:126`, `:146` |
| S2-10.6 storage failure → `err`, never throws | pass | `RI/sqlite-routine-store.test.ts:54`, `:64`, `:82` |
| S2-11.1 create: unsaved, new id, empty | pass | `RA/create-routine.test.ts:9` |
| S2-11.2 save: draft or ready, limits, name normalised | pass | `RA/save-routine.test.ts:32`, `:45`, `:58`, `:68`; `RD/routine-details.test.ts:18`, `:51`, `:64` |
| S2-11.3 get / notFound | pass | `RA/get-routine.test.ts:21`, `:25` |
| S2-11.4 list: name, status, estimate, count, newest first | pass | `RA/list-routines.test.ts:49`, `:59`, `:75`; "Untitled routine": `RP/routine-texts.test.ts:15` |
| S2-11.5 duplicate stored immediately / notFound | pass | `RA/duplicate-routine.test.ts:33`, `:57` |
| S2-11.6 delete / notFound | pass | `RA/delete-routine.test.ts:21`, `:28` |
| S2-11.7 repository failure: `err`, logged | pass | `RA/get-routine.test.ts:35`, `delete-routine.test.ts:38`, `duplicate-routine.test.ts:67`, `list-routines.test.ts:107`, `save-routine.test.ts:91`, `check-routine.test.ts:62`, `preview-routine.test.ts:74`; `RA/routine-use-case-support.test.ts:17` |
| S2-11.8 fakes only; application 100 % / ≥ 95 % | pass | use-case tests use `InMemoryRoutineStore`, `FakeExerciseReferences`, fake clock and ids; thresholds met (architect gates 2026-12-04) |
| S2-12.1 picker uses the library's search through the public API | pass | `EX/presentation/exercise-picker.test.tsx:49`; the picker reuses `useExerciseLibrary` (`EX/presentation/exercise-picker.tsx:10`, `:24`); QA grep: no matching code in `src/modules/routines` |
| S2-12.2 archived never in the picker | pass | inherited from `FindExercises`: `EX/application/find-exercises.test.ts:44`, `TC/exercises/exercise-reader.contract.ts:43` (phone: checklist G6) |
| S2-12.3 references resolved, archived included | pass | `EX/application/get-exercise-references.test.ts:52`; `RA/routine-inspection.test.ts:37` |
| S2-12.4 unknown id → "unknown", counted as a problem | pass | `EX/application/get-exercise-references.test.ts:83`; `RA/routine-inspection.test.ts:37`; `RD/routine-readiness.test.ts:17` |
| S2-12.5 each distinct exercise looked up once | pass | `EX/application/get-exercise-references.test.ts:91`; `RA/routine-inspection.test.ts:23`; `RA/list-routines.test.ts:89`; `RA/create-exercise-step.test.ts:41` |
| S2-12.6 `routines` imports `exercises` only through its index, no cycle | pass | QA grep: every import is `from '@modules/exercises'`; lint with boundaries and `import/no-cycle` green (architect gates 2026-12-04) |
| S2-13.1 check: Ready, or Draft with every issue | pass | `RA/check-routine.test.ts:28`, `:38`; `RD/routine-readiness.test.ts:17`, `:39`, `:50` |
| S2-13.2 preview: steps + estimate, or issues only | pass | `RA/preview-routine.test.ts:29`, `:56` |
| S2-13.3 reflects edits, never writes | pass | `RA/preview-routine.test.ts:65`; `RA/check-routine.test.ts:54` |
| S2-13.4 built from the shared flattening | pass | `RA/routine-inspection.ts:57` (only application caller of `flattenRoutine`) |
| S2-14.1 defaults kg and metric | pass | `SD/domain/unit-preferences.test.ts:14`; `SD/application/get-unit-preferences.test.ts:14` |
| S2-14.2 lb / mi stored, survive restart, used in editor and preview | pass | `SD/presentation/units-section.test.tsx:29`, `:39`, `:49`; `src/core/di/settings-registrations.test.ts:47`; `RP/routine-editor-steps.test.tsx:150`, `:212`; `RP/preview-texts.test.ts:61` (phone: checklist G1–G4) |
| S2-14.3 135 lb → kg → lb shows 135 lb | pass | conversion: `src/shared/domain/weight.test.ts:52`; display rounding: `UI/weight-input.test.tsx:32`; entry in lb: `RP/routine-editor-steps.test.tsx:150` (end to end: checklist G3; see note N1) |
| S2-14.4 m / km input, m below 1 km, km from 1 km; mi | pass | `SD/domain/unit-preferences.test.ts:19`, `:34`; `RP/routine-editor-steps.test.tsx:212`; `UI/distance-input.test.tsx:40`, `:72` |
| S2-14.5 other modules read it through `@modules/settings` | pass | QA grep: `routines` imports only `@modules/settings` (`useUnitPreferences`, `distanceDisplayUnit`, `distanceInputUnits`, type `UnitPreferences`) |
| S2-14.6 store contract: fake and SQLite | pass | `TC/settings/unit-preferences-store.contract.ts`, run by `TF/in-memory-unit-preferences-store.test.ts:5` and `SD/infrastructure/sqlite-unit-preferences-store.test.ts:12` |
| S2-15.1 duration input: `1:30`, `90`, `0:45`; invalid text | pass | `UI/duration-input.test.tsx:43`, `:66`; `UI/number-formats.test.ts:25` |
| S2-15.2 weight / distance: `.` or `,`, unit in the label | pass | `UI/weight-input.test.tsx:23`, `:45`; `UI/distance-input.test.tsx:9`, `:23` |
| S2-15.3 whole numbers: digits only, empty = no value | pass | `UI/whole-number-input.test.tsx:39`, `:49` |
| S2-15.4 touch targets; label queries; coverage | pass | `UI/duration-input.test.tsx:112`, `UI/weight-input.test.tsx:78`, `UI/whole-number-input.test.tsx:72`, `UI/distance-input.test.tsx:105`; presentation threshold met (architect gates) |
| S2-16.1 empty state, placeholder gone | pass | `RP/routines-screen.test.tsx:60` |
| S2-16.2 rows: name, status with total or problems, count, order | pass | `RP/routines-screen.test.tsx:69`; `RP/routine-texts.test.ts:40`, `:50` |
| S2-16.3 row → editor; New routine → new editor | pass | `RP/routines-screen.test.tsx:99`, `:107` |
| S2-16.4 Duplicate; Delete with "Delete '…'?" and Cancel | pass | `RP/routines-screen.test.tsx:123`, `:136`, `:154`, `:166` |
| S2-16.5 loading, error with Retry | pass | `RP/routines-screen.test.tsx:190`, `:197` |
| S2-16.6 changes reflected after the editor | pass | `RP/routines-screen.test.tsx:208` |
| S2-17.1 editor fields, nodes, status, Save | pass | `RP/routine-editor-screen.test.tsx:47`, `:59` |
| S2-17.2 Save always works, confirmation, status | pass | `RP/routine-editor-screen.test.tsx:138`, `:154`, `:169` |
| S2-17.3 problems: domain messages, tap jumps and expands | pass | `RP/routine-editor-screen.test.tsx:204`, `:218`, `:232` |
| S2-17.4 "Discard changes?" on leaving | pass | `RP/routine-editor-screen.test.tsx:260`, `:268`, `:285` (Android Back button: checklist F1) |
| S2-17.5 unchanged after a full restart | phone only | `src/core/di/composition-root.routines.test.ts:126` (SQLite app database) passes; checklist C8, E5 |
| S2-17.6 view model; edits through the domain functions | pass | `RP/use-routine-editor.test.tsx` (all); every action in `RP/use-routine-tree.ts` calls one domain edit |
| S2-18.1 Add menu: Exercise, Rest, Block, From template | pass | `RP/routine-editor-blocks.test.tsx:42`, `:54`, `:64`, `:81`, `:92` |
| S2-18.2 block shows label, rounds, rest; inputs | pass | `RP/routine-editor-blocks.test.tsx:104`, `:115`, `:122`, `:143` |
| S2-18.3 nesting indented and announced with level | pass | `RP/routine-editor-blocks.test.tsx:149` |
| S2-18.4 Collapse / Expand, summary, not saved | pass | `RP/routine-editor-blocks.test.tsx:166`, `:179`; `RP/use-routine-editor.test.tsx:276` |
| S2-18.5 rest shows "Rest 20 s" with input | pass | `RP/routine-editor-blocks.test.tsx:191` |
| S2-18.6 Remove; block asks first | pass | `RP/routine-editor-blocks.test.tsx:210`, `:218` |
| S2-18.7 large routine responsive | phone only | `RP/routine-editor-blocks.test.tsx:258` (render budget, virtualised) passes; checklist I1–I4 (decides B2-1) |
| S2-19.1 Move up / Move down; disabled at the ends | pass | `RP/routine-editor-moves.test.tsx:70`, `:80` |
| S2-19.2 "Move to…" destinations without self and descendants | pass | `RP/routine-editor-moves.test.tsx:90`, `:108`; `RD/routine-moves.test.ts:234` |
| S2-19.3 moved node scrolled into view, focus kept | phone only | focus / highlight: `RP/routine-editor-moves.test.tsx:108`, `:127`; `RP/use-routine-editor.test.tsx:191`; scrolling (`RP/routine-editor-view.tsx:133`) and TalkBack focus (`RP/node-frame.tsx:62`): checklist H6, H7 |
| S2-19.4 drop handler = domain `moveNode`, equal to the button path | pass | `RP/use-routine-editor.test.tsx:210`, `:226`; `RP/resolve-drop.test.ts:34`, `:47`, `:96` |
| S2-19.5 drop into itself rejected, snap back; targets exclude the block | phone only | handler and targets: `RP/use-routine-editor.test.tsx:256`, `RP/routine-editor-moves.test.tsx:156`, `:167`, `RP/resolve-drop.test.ts:120`; snap-back animation: checklist H4 |
| S2-19.6 dropped block carries its subtree | pass | `RP/use-routine-editor.test.tsx:241`; `RD/routine-moves.test.ts:71` |
| S2-19.7 drop is an unsaved change; preview reflects it | pass | `RP/use-routine-editor.test.tsx:210` (`isDirty`); preview reads the edited routine: `RP/routine-editor-preview.test.tsx:72` |
| S2-19.8 drag handle "Reorder '…'" with hint; buttons reachable | pass | `RP/routine-editor-moves.test.tsx:138` |
| S2-19.9 drag within a block; responsive with a large routine | phone only | checklist H1, I3 |
| S2-19.10 dragging a block moves its children | phone only | `RP/routine-editor-moves.test.tsx:167`, `:178`, `:189` pass; checklist H2 |
| S2-19.11 drag into / out of nested blocks (offered, T8) | phone only | `RP/resolve-drop.test.ts:80`, `:88`, `:109` pass; checklist H3 |
| S2-19.12 release outside a target; scrolling never drags | phone only | `RP/resolve-drop.test.ts:146`, `:158` pass; checklist H4, H5 |
| S2-20.1 name, Custom badge, mode switch, set rows | pass | `RP/routine-editor-steps.test.tsx:72` |
| S2-20.2 fields per tracked metric; untracked target kept with hint | pass | `RP/routine-editor-steps.test.tsx:81`, `:95`, `:110`; `RP/set-fields.test.ts:8`–`:51` |
| S2-20.3 mode switch deletes nothing, fills work duration | pass | `RP/routine-editor-steps.test.tsx:123`; `RD/routine-edits.test.ts:233`, `:254` |
| S2-20.4 Add set copies; Remove set; last set disabled | pass | `RP/routine-editor-steps.test.tsx:133` |
| S2-20.5 preferred units and shared inputs | pass | `RP/routine-editor-steps.test.tsx:150`, `:212`, `:225` |
| S2-20.6 Change exercise keeps mode, sets, targets | pass | `RP/routine-editor-steps.test.tsx:167` |
| S2-20.7 archived "(deleted)"; unknown "Exercise not found" | pass | `RP/routine-editor-steps.test.tsx:185`, `:194`; `RD/routine-readiness.test.ts:17` |
| S2-21.1 picker: search field and filters, same results and order | pass | `EX/presentation/exercise-picker.test.tsx:38`, `:49` |
| S2-21.2 tapped exercise used, default mode | pass | `RP/routine-editor-blocks.test.tsx:92`; `RP/routine-editor-steps.test.tsx:167`; `RA/create-exercise-step.test.ts:27`, `:34` |
| S2-21.3 no archived; Custom badge | pass | `EX/presentation/exercise-picker.test.tsx:69`; archived: see S2-12.2 |
| S2-21.4 cancelling adds nothing | pass | `RP/routine-editor-blocks.test.tsx:81`; `EX/presentation/exercise-picker.test.tsx:86` |
| S2-21.5 loading / error with Retry | pass | `EX/presentation/exercise-picker.test.tsx:97`, `:104` |
| S2-22.1 form prefilled, description, live duration | pass | `RP/routine-editor-templates.test.tsx:70`, `:83`, `:94`, `:188` |
| S2-22.2 invalid: nothing inserted, problems next to fields | pass | `RP/routine-editor-templates.test.tsx:106` |
| S2-22.3 inserted into the Add block, expanded, editable | pass | `RP/routine-editor-templates.test.tsx:119` |
| S2-22.4 list from the registry (extra fake template) | pass | `RP/routine-editor-templates.test.tsx:70` |
| S2-23.1 total, estimated part, numbered steps, labels | pass | `RP/routine-editor-preview.test.tsx:52`; `RP/preview-texts.test.ts:36`, `:46`, `:55`, `:61`, `:73`, `:92` |
| S2-23.2 unsaved edits reflected | pass | `RP/routine-editor-preview.test.tsx:72` |
| S2-23.3 Draft: "Fix n problems…", tap jumps | pass | `RP/routine-editor-preview.test.tsx:88`, `:102` |
| S2-23.4 500+ steps virtualised | pass | `RP/routine-editor-preview.test.tsx:119` (`MAX_MOUNTED_PREVIEW_STEPS`) |
| S2-23.5 steps and total from the use case only | pass | `RP/routine-editor-preview.test.tsx:52` (stubbed `PreviewRoutine`); presentation only formats (`RP/routine-texts.ts`, `RP/preview-texts.ts`) |
| S2-24.1 demo routine built through the UI | pass | `RP/demo-routine.acceptance.test.tsx:90` (stored tree, Ready, "about 7 min 48 s", 11 steps in order) |
| S2-24.2 written first, seen failing | **not recorded** | the ui-dev red-first evidence was lost with the earlier session's context and is not reconstructed (see Close-out, B2-7) |
| S2-25.1 Stryker on `routines/domain` ≥ 80 % | **pass** | 91.92 % full run, 96.95 % after the logic survivors were killed; see "Mutation testing" |
| S2-25.2 pending Sprint 1 run on `exercises/domain` | **pending** | user decision; see "Mutation testing" |
| S2-26.1 checklist covers the listed items | pass | "Phone checklist (S2-26)" below |
| S2-26.2 results reported (phone, Android, builds, failures) | **pass** | user report 2026-12-04: "everything seems to be working" (Build 6 APK); per-step details not recorded, see Close-out |
| S2-27.1 ADR-005 records every listed topic | pass | `docs/adr/005-routine-builder.md` §1–§11 (flatten and `workout`, step list, storage and versioning, exercises across modules, editor state, units, template registry, drag-and-drop incl. nested drops and Expo Go / APK, dependencies) |
| S2-27.2 patterns named with their problem | pass | `docs/adr/005-routine-builder.md` §12 |

**Counts (141 criteria):** 131 pass · 8 phone only (covered by the user's S2-26 run) · 1 not recorded (S2-24.2) · 1 carried over (S2-25.2 `exercises/domain` Stryker) · 0 fail.

**Note N1 (no bug).** `RP/routine-editor-steps.test.tsx:150` is titled "…the stored value round-trips (S2-14)" but only checks the field after typing 135 lb; it does not switch units or read the stored value. S2-14.3 is still covered by the domain conversion test and the display-rounding test cited above, plus checklist G3. ui-dev may rename or extend the test the next time the file changes (B2-2 already lists it for splitting).

### Definition of Done item 4 (DRY), QA checks

| Rule | Result | How checked |
|---|---|---|
| One flattening (S2-01) | pass | grep: one `flattenRoutine` (`RD/flatten-routine.ts:23`), two callers (`RA/routine-inspection.ts:57`, `RD/routine-templates.ts:183`). Outside the domain, only the presentation reads `.children`, and only for counts (`RP/resolve-drop.ts:20`, `RP/node-texts.ts:84`, `RP/routine-editor-view.tsx:145`, `:230`); the only recursion is the Data Mapper in `RI/routine-document.ts` (accepted, ADR-005 §13) |
| One defaults factory (S2-04) | pass | grep: `DEFAULT_*` and `defaultExerciseSet` are defined only in `RD/routine-node-factory.ts:68`–`:89`; reused by `RD/routine-edits.ts:20`; templates build through the factory; no default literal in `RP/` or `RA/` (the only numbers there are `SECONDS_PER_MINUTE` and `MAX_MOUNTED_PREVIEW_STEPS`) |
| Validation only in `validateRoutine` (S0-22) | pass | grep: `validateRoutine(` called only by `RD/routine-readiness.ts:65` and `RD/routine-templates.ts:177`; no rule checks in `RP/` or `RA/` (the label input's `maxLength` reads `ROUTINE_LIMITS.blockLabelMaxLength`, `RP/editor-row.tsx:87`) |
| Search only in `exercises` (S2-12) | pass | grep: no search or matching code in `src/modules/routines`; the picker reuses `useExerciseLibrary` |
| One move rule (S2-05, S2-19) | pass | grep: every reorder in `RP/use-routine-tree.ts:173`–`:182` calls `moveNodeUp` / `moveNodeDown` / `moveNodeInto` / `moveNode`; `resolveDrop` only computes `(node, parent, index)`; no `splice` / swap outside the domain |
| S2-03: single `removeFileQuietly` | pass | grep: one definition (`EX/infrastructure/file-cleanup.ts:9`), no other quiet-delete helper |

### Gates

Not run by QA (QA role rule; the main session and the devs run them). Latest real results: the architect's run after the review fixes (2026-12-04, "Gate results" above): `tsc` exit 0, `lint` exit 0, `format:check` exit 0, 282 / 282 suites and 2978 / 2978 tests with every per-layer threshold met. `npx expo-doctor`: 20/20 in the Phase 1 record (2026-11-22); not re-run since. This QA pass changed only `.md` files.

### Mutation testing

**Run on 2026-12-04 by the main session, with the user's approval (S2-25.1: pass).**

1. **Full run** on `src/modules/routines/domain/**` (`systemd-run --user --scope -p MemoryHigh=… -p MemoryMax=… -p MemorySwapMax=0 npx stryker run --concurrency 1 --mutate 'src/modules/routines/domain/**/*.ts,!src/**/*.test.ts'`; cap raised live from 2.5 GB to 5 GB with the user's approval): 953 mutants, 74 min, peak about 3.3 GB. **Score 91.92 %** (359 killed, 5 timeouts, 32 survived, 557 compile errors excluded). 100 %: `flatten-routine`, `duration-estimate`, `validate-routine`, `routine-node-factory`, `routine-readiness`, `routine-details`, `routine-iterator`, `tabata`.
2. **Survivors:** 16 StringLiteral mutants on user-facing messages and field labels — **accepted by the user** ("messages are not important"); 16 logic mutants — handed to core-dev.
3. **core-dev (test-first):** 11 logic mutants killed by new or tightened tests (each new test seen failing with the exact mutation applied by hand, then passing on the real code): `routine-copy.ts` case folding, `routine-edits.ts` error details and reps mode switch, `routine-moves.ts` `isWithin` / past-the-end / destination labels, `common-fields.ts` reps flag, `template-parameters.ts` reps-target check. 5 were **equivalent**: 3 removed by deleting redundant guards in `routine-moves.ts` (behaviour unchanged, 100 % coverage kept); 2 remain by design — `routine-moves.ts` initial `labels = []` (always overwritten by the root before it is read) and `routine-templates.ts` preview id counter direction (ids are internal to `previewTemplate`, never returned).
4. **Scoped re-run** of the 6 changed files (`--concurrency 2`, cap 8 GB, peak about 3.8 GB, 34 min): 392 mutants, **score 96.95 %**; survivors are exactly the 2 equivalent mutants above and 3 accepted message strings in `template-parameters.ts`. Gates after the fixes: `tsc` 0, `lint` 0, `format:check` 0, 282 / 282 suites, 2985 / 2985 tests, every per-layer threshold met.

The `reports/mutation/` folder now holds the scoped re-run. The pending Sprint 1 run on `exercises/domain` (S2-25.2, S1-08.11) is still open: user decision.

### Bugs

None found. No criterion failed. The open items are the pending ones above and the existing carry-overs B2-1 to B2-7.

### Phone checklist (S2-26)

Before starting, write down: **phone model, Android version, Expo Go version, the release build installed before the update (Sprint 1, "build N") and after it (Sprint 2, "build M")**. Then record every failed step with what you saw, and the answers to I4 and H8. Tick a step only when you see the expected result. Steps marked **[APK]** must also be done in the release APK; everything else can be done in Expo Go only.

**How to run.** Expo Go: on the computer run `source ~/.nvm/nvm.sh && nvm use && npm start` and scan the QR code with Expo Go (same Wi-Fi). Release APK: install it through the in-app update (A1). Routines saved in Expo Go do **not** appear in the APK (each app has its own storage). "Close fully" means swiping the app away in Recents, then opening it again.

**A. Update the release APK from the Sprint 1 build (demo 7)**
- [ ] A1 **[APK]** On the phone, the Sprint 1 release build is installed and has at least one custom exercise of your own (create "QA Sprint 1 custom" with a photo if there is none). Note the build number in Settings. Push this sprint to `main` and wait for the new release "build M". Open the old app; the update dialog offers build M; tap **Update** and install. Expected: the app opens without "Startup failed"; Settings shows "Version 0.1.0 (build M)"; the Exercises tab shows the full library **and** your custom exercise unchanged (name, metrics, photo); the Routines tab shows "No routines yet" with **New routine**; Settings → Units shows **kg** and **Metric (m, km)** selected.
- [ ] A2 **[APK]** Close fully, reopen. Expected: same as A1, no update dialog for build M again.

**B. Smoke (every sprint)**
- [ ] B1 **[APK]** Open the app. Expected: a short loading state, then the tabs, no "Startup failed". Tap Workout, Routines, Exercises, Progress, Settings in turn: each screen opens. Routines: "No routines yet" (or your list) and **New routine**, no "Coming soon". Settings: a **Units** section with "Weight unit" and "Distance unit", the Offline images section, Credits, and the version ("development build" in Expo Go, "build M" in the APK).

**C. Build the demo routine (demo 1–4)**
- [ ] C1 **[APK]** Routines → **New routine**. In "Routine name" type "Demo circuit". Expected: the editor shows the name and Notes fields, an **Edit / Preview** switch, a status line saying "Draft · …", and **Save**.
- [ ] C2 **[APK]** Tap the bottom **Add** → **Block**. Expected: a block row "Block" with "3 rounds" and fields for Label, Rounds (3) and Rest between rounds. Type `1:30` in "Rest between rounds". Expected: "1 min 30 s rest between rounds" appears.
- [ ] C3 **[APK]** Tap the **Add** inside the block (just below the block's contents) → **Exercise**. Expected: a picker with "Search exercises" and the muscle / equipment / category filters, like the Exercises tab. Type "push", tap **Pushups**. Expected: a Pushups step inside the block (indented) with one set. Tap **Timed**: a "Work duration" field with `0:30` appears. Change it to `0:40`.
- [ ] C4 **[APK]** Block **Add** → **Rest**. Expected: "Rest 1 min" after Pushups. Change its duration to `0:20`. Expected: "Rest 20 s".
- [ ] C5 **[APK]** Block **Add** → **Exercise**, search "squat", tap **Bodyweight Squat**. Make sure **Reps** is selected and type `12` in Reps.
- [ ] C6 **[APK]** Expected status: "Ready · about 7 min 48 s". Tap **Preview**. Expected: "about 7 min 48 s", "1 min 48 s estimated for 3 rep-based sets" and 11 numbered steps: 1. Pushups · 40 s · Round 1/3; 2. Rest 20 s; 3. Bodyweight Squat · 12 reps; 4. Rest 1 min 30 s · between rounds; then the same for rounds 2/3 and 3/3, with **no** rest after step 11. Tap **Edit** to go back.
- [ ] C7 **[APK]** Tap **Save**. Expected: "Saved" and the status stays Ready. Go back to the list. Expected: a row "Demo circuit" with "Ready · about 8 min" and "2 exercises".
- [ ] C8 **[APK]** Close fully and reopen. Expected: "Demo circuit" is in the list; opening it shows the same block, steps and values, and Preview shows the same 11 steps and total (demo 4).

**D. Duplicate, reorder, collapse, template, delete (demo 5)**
- [ ] D1 **[APK]** In the list, tap the More button at the right of "Demo circuit" → **Duplicate**. Expected: "Demo circuit (copy)" appears at the top of the list. Open it.
- [ ] D2 **[APK]** Long-press the **≡** handle of "Rest 20 s" and drag it above Pushups; let go. Expected: the rest is now first in the block; the status total is unchanged. Then tap **Down** on the rest. Expected: it is back after Pushups and stays highlighted.
- [ ] D3 Tap **Collapse** on the block. Expected: its children are hidden and it shows "3 rounds · 3 items". Tap **Expand**: they are back.
- [ ] D4 Change Bodyweight Squat's Reps from 12 to `15`. Expected: the status changes to "Ready · about 8 min 15 s"; Preview shows "2 min 15 s estimated for 3 rep-based sets".
- [ ] D5 **[APK]** Tap the bottom **Add** → **From template**. Expected: Tabata, EMOM, Superset and Pyramid, each with a one-line description. Choose **Tabata**. Expected: Rounds 8, Work `0:20`, Rest `0:10`. Pick one exercise (e.g. Pushups). Expected: the resulting duration "3 min 50 s". Tap **Insert**. Expected: a block "Tabata" (8 rounds, 10 s rest between rounds, Pushups timed 20 s) at the end of the top level, expanded; the status becomes "Ready · about 12 min 5 s".
- [ ] D6 **[APK]** **Save**, go back. More on "Demo circuit (copy)" → **Delete**. Expected: "Delete 'Demo circuit (copy)'?"; **Cancel** keeps it. Delete again and confirm with **Delete routine**. Expected: it is gone. Open "Demo circuit": it is unchanged (12 reps, no Tabata, "about 7 min 48 s").

**E. Drafts and problems (demo 6, restart persistence)**
- [ ] E1 **[APK]** **New routine**, name "Draft test". **Add** → **Block** (block A). Inside A, **Add** → **Block** (block B, left empty). **Save**. Expected: "Saved" and "Draft · 1 problem"; back in the list the row shows "Draft · 1 problem".
- [ ] E2 **[APK]** Open "Draft test". Expected: block B shows "A block needs at least one exercise, rest or block." inline. Collapse block A. Tap **Show 1 problem** and tap the problem. Expected: block A expands and block B is scrolled into view and highlighted.
- [ ] E3 Tap **Preview**. Expected: "Fix 1 problem to see the preview" with the problem listed and no steps. Tapping the problem goes back to Edit and highlights block B.
- [ ] E4 **New routine**, leave the name empty, **Add** → **Rest**, **Save**, go back. Expected: a row "Untitled routine" with "Draft · 1 problem"; opening it and tapping **Show 1 problem** shows "Give the routine a name."
- [ ] E5 **[APK]** Close fully and reopen. Expected: "Demo circuit" (Ready), "Draft test" and "Untitled routine" (Drafts) are listed with the same status and problems; "Draft test" still has blocks A and B.

**F. Leaving with unsaved changes (S2-17, D6)**
- [ ] F1 **[APK]** Open "Demo circuit", add a letter to the name, press **Android Back** (button or back gesture). Expected: "Discard changes?". **Keep editing** stays in the editor with your change. Press Back again → **Discard**. Expected: the list shows the old name.
- [ ] F2 Same with the back arrow in the header. Expected: the same dialog and behaviour.
- [ ] F3 Change something, **Save**, then go back. Expected: no dialog.
- [ ] F4 Open a routine, only collapse and expand a block, go back. Expected: no dialog (collapsing is not a change).

**G. Units, exercise steps, deleted exercise (S2-14, S2-20, decision Q2)**
- [ ] G1 **[APK]** Settings → Units → Weight unit **lb**. Close fully and reopen. Expected: **lb** is still selected.
- [ ] G2 New routine "Units test": **Add** → **Exercise** → **Barbell Squat**. Expected: Reps and a Weight field labelled in lb. Type Reps `5`, Weight `135`. Tap **Add set**. Expected: set 2 copies 5 reps / 135 lb. **Remove set** on set 2 removes it; with one set left, **Remove set** is greyed out. **Save**. Preview shows "135 lb".
- [ ] G3 **[APK]** Without touching the routine: Settings → Units → **kg**; open "Units test". Expected: the weight shows `61.23` kg (Preview "61.23 kg"). Settings → **lb** again, open it. Expected: exactly `135` lb again (not 134.99 or 135.01).
- [ ] G4 Exercises → **Add exercise** "QA Run" (any category and primary muscle) with metrics **Time** and **Distance**; save. In "Units test" **Add** → **Exercise** → QA Run. Expected: Timed mode with Work duration `0:30` (an exercise that tracks time but not reps starts timed). Distance offers **m** and **km**; type `1500` in m. Expected: Preview shows "1.5 km"; with `800` m it shows "800 m". Settings → Distance unit **Imperial (mi)**: the field offers only mi and Preview shows "0.93 mi" for 1500 m. Set the units back to kg and Metric.
- [ ] G5 On Barbell Squat tap **Timed**. Expected: Work duration `0:30` appears and reps and weight are kept; tap **Reps** again: nothing was lost.
- [ ] G6 **[APK]** Exercises → **Add exercise** "QA Delete Me" (any category and primary muscle, metric Reps), save. New routine "Q2 test" with QA Delete Me, Reps `10`, **Save** (Ready). In the Exercises tab, delete "QA Delete Me". Back in Routines: "Q2 test" is still **Ready**. Open it. Expected: the step shows "QA Delete Me (deleted)" and **Change exercise**; Preview shows "(deleted)" too. **Add** → **Exercise**, search "QA Delete": it is not listed (custom exercises show "Custom"). Cancel. Tap **Change exercise** → Pushups. Expected: the step is now Pushups with 10 reps kept.

**H. Drag-and-drop and the Move buttons (S2-19, D4)**

Prepare "Drag test": top level Pushups; Rest `0:20`; a block labelled "Circuit" containing Bodyweight Squat, Rest `0:30` and a block labelled "Inner" containing Plank; then at the top level a Rest `1:00`. Save.
- [ ] H1 **[APK]** Long-press the **≡** of "Rest 30 s" in Circuit and drag it above Bodyweight Squat. Expected: the row follows your finger, the other rows make room, and it lands where you let go; Preview reflects the new order; going back asks "Discard changes?" (Keep editing).
- [ ] H2 **[APK]** Long-press the **≡** of "Circuit". Expected: it folds into one row ("3 rounds · 3 items") as you grab it. Drag it above Pushups and let go. Expected: Circuit and all its children (same order, Inner with Plank inside) are now first; Circuit is expanded again after the drop.
- [ ] H3 **[APK]** Drag the top-level "Rest 20 s" into Circuit, between Bodyweight Squat and the next row. Expected: it lands inside Circuit (indented one more level). Drag Plank out of Inner and drop it at the top level (below the last top-level row). Expected: it lands at the top level (not indented). Drag something into Inner. Expected: it lands inside Inner.
- [ ] H4 Start dragging a row and let go where it started, or drag it to the screen header and let go. Expected: nothing changes and the row returns to its place. Try to drop Circuit inside itself: it folds on grab, so it cannot land inside itself; nothing breaks.
- [ ] H5 Swipe the list up and down starting on rows (not on **≡**). Expected: it scrolls and never starts a drag. Tap **≡** of an expanded block briefly without holding. Expected: it may fold for a moment, then it is as before, with no change.
- [ ] H6 **Up** / **Down**: the first child's **Up** and the last child's **Down** are greyed out. **Move to…** on Pushups lists "Top level", "Circuit", "Circuit › Inner"; on Circuit, the list has neither "Circuit" nor "Circuit › Inner". Choose "Circuit › Inner" for Pushups. Expected: Pushups is now the last item in Inner, scrolled into view and highlighted.
- [ ] H7 Turn on TalkBack (Settings → Accessibility → TalkBack). Swipe through a row. Expected: "Reorder 'Pushups'" with the hint "Long-press and drag to move. Or use Move up, Move down or Move to…", then "Move up 'Pushups'" (announced as disabled on a first child), "Move down", "Move to…" and "Remove". Blocks are read like "Block 'Circuit', level 1, 3 rounds", "Block 'Inner', level 2, …". Double-tap **Move down**: the node moves and TalkBack focus stays on it. Double-tap **Move to…** and pick a destination: it works without dragging. Turn TalkBack off.
- [ ] H8 Record for ADR-005 §10: did dragging an **expanded** block (H2) work reliably? If not, the fallback applies (blocks drag only while collapsed); say so in the results.

**I. Large routine (S2-18, S2-19, B2-1)**
- [ ] I1 New routine "Large": tap the bottom **Add** → **Block** 10 times. In each block add 10 rests with the block's **Add** → **Rest**, then **Collapse** that block to keep the list short (about 5 minutes of tapping; 110 nodes). Expand every block again and **Save**.
- [ ] I2 Fling up and down several times. Expected: smooth scrolling, no rows that stay blank, no freeze. Change a rest's duration near the bottom by typing: the characters appear without visible delay, and the status total updates within about a second.
- [ ] I3 Drag a rest from one block to another, and drag a collapsed block to the top. Expected: the row follows your finger without stutter and lands correctly.
- [ ] I4 Open **Preview** (300 steps) and scroll to the end. Expected: smooth. Go back to the list (now 5 or more routines) and note how long it takes to show. **Record:** any lag in I2–I4 (decides B2-1), and whether the list took longer than about 0.3 s (decides B2-3).

**J. Templates on the phone (S2-22)**
- [ ] J1 **Add** → **From template** → **Superset** with one exercise → **Insert**. Expected: nothing is inserted and a message shows next to the exercises field. Add a second exercise → **Insert**. Expected: a "Superset" block (3 rounds, 1 min 30 s rest between rounds, 10 reps each).
- [ ] J2 **Pyramid** with one exercise: switch **Back again** on. Expected: the shown duration grows. Set "from" equal to "to". Expected: a message next to the field and **Insert** inserts nothing.
- [ ] J3 In a new routine named "EMOM test", **Add** → **From template** → **EMOM** with one exercise (e.g. Pushups) and a reps target of `8`, **Insert**. Expected: an "EMOM" block of 10 rounds; the status is "Ready · 10 min" (no "about": every step is timed); Preview shows each minute as "Pushups · 1 min · 8 reps · Round n/10".

---

## Close-out (main session, 2026-12-04)

- **Shipped:** commit `2da8c32` "Sprint 2: routine builder" pushed to `main`; CI passed (quality 5 min, release plan, signed APK build 18 min) and published release **Build 6** (`exercise-tracker-build-6.apk`, 50 MB).
- **Phone checklist (S2-26):** run by the user; reported on 2026-12-04 that everything works. Device details, per-step results and the answers to H8 (collapse-on-grab fallback) and I4 (routines list time) were not reported, so ADR-005 §10 keeps collapse-on-grab and B2-1 / B2-3 stay open as written.
- **Stryker (S2-25):** see "Mutation testing" above (91.92 % → 96.95 % on the changed files; only equivalent mutants and accepted message strings survive). The Sprint 1 `exercises/domain` run (S2-25.2, S1-08.11) is carried over.
- **Expo SDK patch updates:** `expo` 58.0.26 → 58.1.1 plus 6 patch bumps (`expo-doctor` 20/20). After the update, an older Expo Go on the phone failed with `Cannot find native module 'ExpoApplication'` (`expo-modules-core` 58.2.1); the fix is to keep Expo Go up to date. The release APK is not affected (it bundles its own native code).
- **B2-7 / S2-24.2:** the Phase 2 agents' TDD evidence was in the context of an earlier session that ended before it was recorded; it is not reconstructed. The review fixes, the Stryker follow-up and the `runStorageOperation` refactor have their red-first evidence recorded above.
- **Carry-overs:** B2-1 to B2-6 (`BACKLOG.md`); B2-5 (module dependency allowlist) is due before Sprint 3.
