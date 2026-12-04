# ADR-005: Routine builder

- **Status:** Accepted (Sprint 2 close-out, 2026-12-04). Proposed in Phase 1 (architect, 2026-11-22);
  Phase 2 design review on 2026-12-04 (implementation notes in §13); accepted after the user ran the
  S2-26 phone checklist on Build 6. No H8 failure was reported, so §10 keeps collapse-on-grab;
  row memoisation stays open as B2-1.
- **Date:** 2026-11-22
- **Deciders:** architect; user decisions D1–D6 of 2026-11-22 (`docs/sprints/sprint-2.md`
  "Decisions")
- **Amends:** ADR-001 §1 (dependencies), §2 ("how `workout` reads a routine tree", now decided),
  §8 (Jest setup); ADR-002 §2 ("to confirm in Sprint 3: where `flatten` lives", now decided)

## Context

Sprint 2 turns the Routines tab into a routine builder: nested blocks of exercises and rests,
per-set targets, templates, drafts, a live preview of exactly what the Sprint 3 timer will play,
drag-and-drop reordering with button fallbacks (D4) and a units preference (D5). Constraints:
Expo Go on Android and the release APK; local SQLite; strict layering (module domains may not
import each other); one flattening shared by preview and timer (DRY); one reorder rule for
buttons and gestures.

## Decisions

### 1. Flattening lives in `routines/domain`, next to the Composite (S2-01, T1)

- **One function:** `flattenRoutine(routine: ValidatedRoutine): StepList` in
  `src/modules/routines/domain/flatten-routine.ts`. Pure, deterministic, frozen output.
- **Input: validated routines only** (A7). Drafts show their problems instead of a partial list.
  This keeps flattening total: no 0 rounds, no empty blocks, no 0 s timed sets, no 0 s standalone
  rests can reach it, so "no step has a zero duration" holds by construction.
- **How `workout` consumes it (Sprint 3):** dependencies go `workout → routines → exercises`.
  `routines` publishes the step list types (`PlannedStep`, `StepList`, …) through its `index.ts`
  and, in Sprint 3, a use case such as `GetWorkoutPlan(routineId)` that loads the routine, checks
  readiness (§5) and returns `{ routine, steps: flattenRoutine(validated) }`. The workout
  application layer maps each `PlannedStep` 1:1 into its engine's own `Step` (adding `countdown`
  around it, ADR-002 §2). A 1:1 map of list items is not a second traversal; no tree walking
  exists outside `routines/domain`. Rejected: flattening in `workout` (the Sprint 2 preview would
  then need `routines → workout`, a cycle once `workout` reads routines); mapping the tree into a
  workout-owned tree (a second Composite and a second traversal).
- **Rules** (ADR-002 §2, made precise): a block's children appear `repeat` times;
  `restBetweenRounds` > 0 between rounds, never after the last round; each set is one work step
  followed by its `restAfter` when > 0; a rest generated from a set is dropped when nothing follows
  it (the routine's end); a standalone rest is always emitted (the user put it there); two rests
  from different sources may follow each other (both were configured; the preview shows them).

### 2. The step list type (S2-01)

`src/modules/routines/domain/step-list.ts`: `PlannedStep = PlannedTimedWork | PlannedRepsWork |
PlannedRest` (kinds `work-timed`, `work-reps`, `rest`, as in ADR-002). Every step carries its
origin: node `path`, `rounds` (one `{ blockId, number, of }` per enclosing block with
`repeat` > 1, outermost first). Work steps add `exerciseStepId`, `exerciseId`, `set { number, of }`,
`target` (the set's targets) and either `duration` (timed) or `reps | null` (reps, `null` =
"until done"). Rests add `restOrigin` (`afterSet`, `betweenRounds`, `standalone`), `duration` and
`restStepId` (standalone only). Numbers are 1-based. Sprint 3 may add fields and kinds; existing
fields never change meaning.

### 3. Duration estimate: a separate pure function over the step list (S2-07, T2, D1)

`estimateDuration(steps: StepList): DurationEstimate` (`total`, `exact`, `estimated`,
`repBasedStepCount`) in `routines/domain/duration-estimate.ts`, with `ESTIMATED_SECONDS_PER_REP = 3`
and `ESTIMATED_UNTIL_DONE_DURATION` (30 s) in the same file. Not part of the step list: the timer
does not need it (SRP), and computing it from the list guarantees preview and total agree.

### 4. Storage: one row per routine with a versioned JSON document (S2-10, T4)

- Table `routines` (owned by the module, `routines/infrastructure/routines.schema.ts`):
  `id` text PK, `name` text, `notes` text, `document` text (JSON tree), `document_version`
  integer, `updated_at` integer (epoch ms, from `Clock`), index on `updated_at`.
- **Why a document, not node tables:** the tree is an aggregate that is always loaded and saved
  whole, of arbitrary depth, never queried by node; one row is one atomic statement (no Unit of
  Work, no orphan nodes on delete); drafts with invalid values round-trip without constraints
  fighting them. Cost: no foreign key from steps to exercises (exercises are never hard-deleted,
  ADR-004 §6, and unknown ids are reported as problems) and no SQL query by exercise (not needed).
- **Document v1:** explicit units in keys (`restBetweenRoundsMs`, `durationMs`, `restAfterMs`,
  `weightKg`, `distanceM`), node `kind` discriminant, full precision. Mapped by explicit
  row ⇄ domain mappers (Data Mapper) with validating decoders; an undecodable row is
  `routines.storageFailed`. Non-finite numbers are never produced by the UI (S2-15) and are
  rejected by the encoder.
- **Versioning:** `document_version = 1`. A future node kind (AMRAP) is a new `kind` in a new
  document version with one decoder per version and upgraders chained v1 → v2 (Strategy per version
  + Chain of Responsibility, the same scheme the Sprint 6 backup uses; the backup embeds the same
  document). Old rows are upgraded on read; no SQL migration is needed for a node kind.
- **List:** the reader returns whole routines. Status and estimate (S2-11) need the trees, and
  tens of routines of a few KB are read in milliseconds. Cached summary columns were rejected:
  readiness depends on the exercises and on validation rules that change with app updates, so a
  stored status would go stale. Revisit with a caching Decorator if a list takes > 300 ms on the
  phone.
- **Migration:** one generated migration `0001_*` for the routines and settings tables (§7),
  created once by `npm run db:generate` after both schemas exist; the Sprint 1 migration is never
  edited; a migration test upgrades a Sprint 1 database with exercises unchanged.

### 5. Exercises across the module boundary (S2-12, S2-13, S2-21, T3)

- **Public use case, not a shared repository:** `exercises` gains `GetExerciseReferences(ids)` →
  `Map<ExerciseId, ExerciseReference>` (`name`, `isCustom`, `isArchived`, `trackedMetrics`),
  including archived exercises (`findById` with `includeArchived`); ids that do not exist are
  absent; each distinct id is read once. `routines` application depends on that function type from
  `@modules/exercises` directly (injected, faked in tests). A `routines`-owned port plus adapter was
  rejected for now: it would only rename the same shape (YAGNI); if `exercises` ever changes
  shape, the port is introduced then, at one call site per use case.
- **`TrackedMetric` moved to the shared kernel** (`src/shared/domain/tracked-metric.ts`), because
  the routines domain needs it (a new step is `timed` when the exercise tracks `time` but not
  `reps`, S2-04) and module domains may not import each other (ADR-001 §2, the same reason ids are
  shared). `exercises/domain/tracked-metric.ts` re-exports it, so the exercises API is unchanged.
- **Readiness** is a domain rule: `checkReadiness(routine, knownExerciseIds)` = `validateRoutine`
  issues + `routines.unknownExercise` per step whose exercise does not exist. Archived exercises
  are known (D2). The use cases resolve the ids once per request and pass the set in.
- **Picker:** a reusable `ExercisePicker` component exported by `exercises` presentation, built from
  the library's own search hook, filters and rows, so search, filters, order, seeding states and
  "Custom" badges are the library's (no copy of the matching rules; archived exercises never
  appear because `FindExercises` lists active ones only). Shown as an in-screen modal of the editor
  (not a route), so the editor state stays in its view model. On pick, the editor calls the
  routines use case `CreateExerciseStep(exerciseId)` (looks up tracked metrics, builds the step
  with the factory) and adds it with the domain `addNode`.

### 6. Editor state: MVVM view-model hook over the domain functions (S2-17 to S2-20, T7)

- `useRoutineEditor` (routines presentation) holds the in-memory `Routine`, the last saved
  `Routine` and the editor-only collapse set (A11) in React state. **No Zustand:** the state belongs
  to one screen, nothing else reads it, and the picker and template form are in-screen modals.
- Every edit is a call to one pure domain function of S2-05 (`addNode`, `updateBlock`,
  `moveNode`, …) whose result replaces the routine; an `err` leaves it unchanged. New nodes come
  from the `RoutineNodeFactory` and templates from the `TemplateRegistry`, both resolved from DI
  (`RoutineNodeFactoryToken`, `RoutineTemplateRegistryToken`; the composition root builds the
  factory over the `IdGenerator` port).
- **Unsaved changes:** `routine !== lastSaved` (reference inequality). Edits share structure and
  "no-op" edits (Move up on the first child) return the same object, so the check is exact for
  every edit except a manual undo (typing a value back), which counts as a change — acceptable.
- **Plain function calls, not Command objects** (YAGNI while undo is out of scope). If undo
  arrives, the edits become Command values over the same domain functions.
- Readiness and estimate in the header come from `CheckRoutine`, called after edits (debounced by
  the view model); the Preview tab calls `PreviewRoutine`. Neither writes.

### 7. Units preference in `settings` (S2-14, T5, D5)

- Domain: `UnitPreferences { weight: 'kg' | 'lb'; distance: 'metric' | 'imperial' }`,
  `DEFAULT_UNITS`, and the display rules (`distanceDisplayUnit`: m below 1 km, km from 1 km, mi for
  imperial; `distanceInputUnits`: m/km or mi) — `settings/domain/unit-preferences.ts`.
- Application: port `UnitPreferencesStore` and the use cases `GetUnitPreferences` (default when
  nothing saved) and `SetUnitPreferences`. Infrastructure: a `settings` key-value table (`key` PK,
  `value` JSON text), key `units`, so later settings (Sprint 6) are new keys, not new tables.
- Other modules read it **only** through `@modules/settings` (`GetUnitPreferences`, and the
  presentation hook `useUnitPreferences`, re-read when a screen gains focus). Stored data never
  changes with the preference (canonical kg / m, ADR-001); conversion uses the shared `weightIn` /
  `distanceIn`; display rounding (≤ 2 decimals) is presentation (`shared/ui`).

### 8. Templates: Factory per template in a Registry (S2-08, S2-22, D3)

Each template is a `RoutineTemplate` (key, name, description, `fields`, `create(factory, values)`)
returning one ordinary block built with the node factory. A `TemplateRegistry` lists them; the
insert form renders the parameter fields from `fields` (whole number, duration, toggle, exercise
slots), so a new template is one registration with no UI change. Parameter validation by field kind
is written once; templates add only their cross-field rules (pyramid). `previewTemplate` shows the
resulting duration through the shared flatten + estimate.

### 9. "(copy)" names and shared text rules (S2-09, S2-11, T6)

The routines copy name ("(copy)", "(copy 2)", …, 80 characters) is the second occurrence of
exercises' "(custom n)" rule, and routines also need exercises' `normaliseDisplayText` for names.
Copying `normaliseDisplayText`, `characterCount` and the first-free/truncation loop into routines
would duplicate a rule into another module, which the standards forbid outright (§5, "copy-pasting
logic between modules"), so they move to the shared kernel now: `shared/domain/display-text.ts`
(`normaliseDisplayText`, `characterCount`) and `shared/domain/free-name.ts` (`firstFreeName`).
Exercises' `suggestDuplicateName` and routines' `suggestCopyName` become thin callers (each keeps
its own suffix and "taken" test). `comparisonKey` stays in exercises (routines compare names
ignoring case only).

### 10. Drag-and-drop: one flattened, virtualised reorderable list (S2-19, T8, D4)

- **Library:** `react-native-reorderable-list` 0.18 (MIT, JavaScript only, FlatList-based, drag
  handles via `useReorderableDrag`, autoscroll, drop indicator), on `react-native-gesture-handler`
  ~3.3 and `react-native-reanimated` 4.7 / `react-native-worklets` 0.13, the versions bundled with
  Expo SDK 58. It ships no native code, so it runs wherever its peers run: **Expo Go and the release
  APK**. Verified in Phase 1: `npx expo install` picked the SDK versions, `expo-doctor` 20/20, every
  Gesture Handler / Reanimated API the library calls exists in the installed versions (the
  `Gesture.*` builders it uses are deprecated in favour of hooks in Gesture Handler 3 but present),
  and the list renders in Jest (`test/toolchain/drag-and-drop-modules.test.tsx`).
- **Rejected:** a hand-written list on Gesture Handler + Reanimated (more code, the same native
  stack, nothing gained); `react-native-draggable-flatlist` (no release since 2025, written for
  Reanimated 2/3); `react-native-sortables` (well maintained, but ScrollView-based, not virtualised,
  which matters for the 100+ node fixture); one nested list per block (the library's nested lists
  cannot move items between lists, so moving into/out of blocks would be impossible).
- **Approach:** the editor renders **one** list of rows: one row per visible node (indented by
  depth) and one "end of block" row after each expanded block's children (it holds the block's
  **Add** action). Dragging into and out of nested blocks is therefore **offered**: the drop
  position among rows decides the parent. Collapsed blocks are one row.
- **Dragging a block:** pressing an expanded block's drag handle collapses it first (before the
  long-press activates the drag), so the dragged row carries the whole subtree ("3 rounds · 3
  items") and none of its descendants can be a drop target; it is re-expanded after the drop if it
  was expanded before. This is how "its children move with it visually" is met. If the device check
  shows that collapsing on grab disturbs the gesture, the fallback is to enable the handle of a
  block only while it is collapsed (with a hint); recorded at the close-out.
- **Drop → `move`:** presentation has a pure, Jest-tested `resolveDrop(rows, from, to)` that
  returns `{ nodeId, parentId, index }` from the row order **without the dragged row**: the row
  just above the drop position decides — none → (root, 0); an expanded block's header → (that
  block, 0); an end-of-block row of block B → (B's parent, B's index + 1); a node row (leaf or
  collapsed block) → (its parent, its index + 1), with indices taken from the tree with the dragged
  node removed (the domain's "index after removal" convention). The view model's drop handler
  calls the domain `moveNode` with exactly that; `err` (`routines.invalidMove`) leaves the routine
  unchanged and the rows snap back (the list is re-keyed so no stale animation remains). The
  component contains no reorder rule; Move up / Move down / Move to… call the same `moveNode`
  through `moveNodeUp` / `moveNodeDown` / `moveNodeInto`.
- **Accessibility:** every row keeps Move up / Move down / Move to… buttons (TalkBack); the drag
  handle has the label "Reorder '<name>'" and a hint naming the buttons.
- **Performance:** FlatList virtualisation (at most `MAX_MOUNTED_EDITOR_ROWS` = 40 rows mounted);
  the row list is derived with one `locateNodes` pass per edit. *Correction at the design review
  (2026-12-04):* rows are **not** memoised yet: the row context is rebuilt on every render, so every
  mounted row re-renders on each edit or keystroke. Structural sharing makes memoising by node
  identity possible (stable actions context + `memo` row); done only if the S2-26 large-routine step
  shows lag (backlog B2-1).
- **App shell:** the root is wrapped in `GestureHandlerRootView` (ui-dev, `app-shell.tsx`).
- **Device checks (S2-26):** drag within a block, block with children, into/out of nested blocks,
  release outside a target, scrolling without grabbing a handle never drags, responsiveness with
  the large fixture, and the same in the release APK.

### 11. Dependencies and test setup

| Package | Version | Why | Expo Go |
|---|---|---|---|
| `react-native-gesture-handler` | ~3.3.0 (SDK 58) | drag gesture | yes (bundled native module) |
| `react-native-reanimated` | 4.7.1 (SDK 58) | drag animation on the UI thread | yes (bundled native module) |
| `react-native-worklets` | 0.13.0 (SDK 58) | Reanimated 4 peer | yes (bundled native module) |
| `react-native-reorderable-list` | ^0.18.3 | the reorderable FlatList | JS only |

All four were added in one `npx expo install`; `npx expo-doctor` stays 20/20. No development
build is needed. Lint already forbids `react-native-*` in domain and application; tests now prove
it for these packages and prove presentation may use them.

Jest (`app` project): `resolver: 'react-native-reanimated/jest/resolver'` (Reanimated 4 and
Worklets run their JS implementation in Jest) and `setupFiles: test/setup/gesture-and-animation.ts`
(Gesture Handler's own `jestSetup`, plus its web no-op UI-runtime binding, because the native one
asks Worklets for a UI runtime that only exists on a device and fails asynchronously). Proven by
`test/toolchain/drag-and-drop-modules.test.tsx`. Not yet proven: a Metro bundle with the Worklets
Babel plugin (added automatically by `babel-preset-expo`); it is proven by the first Expo Go run and
the release APK build (S2-26), since Phase 1 does not run Metro.

### 12. Patterns and why

| Pattern | Where | Problem it solves here |
|---|---|---|
| **Composite** (Sprint 0) | `Routine` / `Block` / steps | nested repetitions of any depth in one type |
| **Iterator** | `locateNodes` (`routine-iterator.ts`) | one traversal with path, parent, index and depth feeds validation, edits, "Move to…", readiness, list counts and the editor rows |
| **Visitor-like recursive expansion** | `flattenRoutine` | the one place that expands rounds and sets into steps; an exhaustive switch on node kind inside the routines module (allowed by STANDARDS §2) |
| **Factory** | `RoutineNodeFactory` | the single place that knows the defaults and creates ids |
| **Factory + Registry** | `RoutineTemplate`, `TemplateRegistry` | a template is one registration; the form renders from `fields` |
| **Repository + Data Mapper** | `RoutineReader` / `RoutineWriter`, document mappers | use cases test against a fake; the document format stays out of the domain |
| **Strategy per version + Chain of Responsibility** (planned) | document decoders / upgraders | future node kinds and the backup format without SQL migrations |
| **MVVM** | `useRoutineEditor`, list and preview view models | screens render; behaviour is tested through hooks and RNTL |
| **Adapter** | SQLite adapters, `GetExerciseReferences` as the exercises facade | storage and the other module stay behind application types |
| **Result** | every edit, template, use case | invalid moves, parameters and storage failures are values the UI maps |

Not used (YAGNI): Command (no undo), Zustand store (screen-local state), Unit of Work (one-row
writes), a routines-owned exercise port (§5).

### 13. Implementation notes (Phase 2 design review, 2026-12-04)

- **Contract kept.** No Phase 1 signature changed. Additions: `defaultExerciseSet(mode)` (the
  factory's default set, also used by `addSet`, exported); `scaleDuration`, `isDuration` and
  `isPositiveDuration` in the shared `Duration` kernel; `UNKNOWN_EXERCISE_MESSAGE` (domain-internal,
  shared by readiness and `CreateExerciseStep`); the internal split of S2-05 into
  `routine-moves.ts` (the one reorder rule) and `tree-rewrite.ts` (structural sharing), both
  re-exported through `routine-edits.ts`; `templates/template-parameters.ts` (parameter validation per
  field kind, written once) and `templates/common-fields.ts`; `application/routine-inspection.ts`
  (resolve exercises → readiness → flatten → estimate, shared by Save, Check, Preview and List);
  `infrastructure/document-decoding.ts` and `routine-row-mapper.ts` (Data Mapper pieces).
- **Shared helpers extracted at the rule of three** (each had three or more copies across modules):
  `runStorageOperation` (`shared/infrastructure/db/storage-operation.ts`: every SQLite adapter's
  "never throw, map to the module's storage error"), `createOutcomeLogger`
  (`shared/application/outcome-logging.ts`, Factory: each module's use cases pass only which codes
  log at `info` or not at all), `isPositiveDuration` / `isDuration` (`shared/domain/duration.ts`: no
  code outside the value object reads its representation), `countText` (`shared/ui/count-text.ts`).
- **"One traversal" is about business walks.** The recursion in `routine-document.ts` maps the
  stored document structurally (Data Mapper) and stays; it decides nothing about the routine.
- **Type-only import cycles** inside `routines/domain` (`routine-edits` ↔ `routine-moves` /
  `tree-rewrite`, `routine-templates` ↔ `templates/*`) are accepted: the runtime graph is acyclic.
- **Exercise references** are read with one `findById` per distinct id; a batch reader method is
  added only if the routines list takes > 300 ms on the phone (B2-3, same threshold as §4).
- **Module direction** (`workout → routines → exercises`, `routines → settings`) holds today but is
  enforced only by the public-API rule and `import/no-cycle`; an explicit module dependency
  allowlist is added to the boundary policies before Sprint 3 (B2-5). **Done 2026-12-04:**
  `MODULE_DEPENDENCIES` in `tooling/eslint/boundary-policies.js` (ADR-001 §3 addendum).

## Consequences

- Preview and timer share one flattening; Sprint 3 starts from the published step list types.
- One reorder rule (`moveNode`) for buttons and gestures; gestures are verified on the phone only.
- A routine is one JSON row: simple and atomic; future node kinds need a document version, not a
  table change.
- Three native modules bundled with Expo are now direct dependencies; Jest needs a resolver and a
  setup file for them (documented above, proven by a toolchain test).
- Risks to watch at the device check: collapse-on-grab for blocks (§10 fallback), snap-back after
  a rejected drop, editor performance with 100+ nodes while dragging.
