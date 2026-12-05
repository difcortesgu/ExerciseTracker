/**
 * Public API of the `routines` module. Other modules, `app/` routes and the composition root
 * may import this module only through this file (enforced by eslint-plugin-boundaries).
 *
 * Rules (docs/ENGINEERING_STANDARDS.md §1.3, ADR-001):
 * - Re-exports only (`export … from`); no logic here (enforced by lint).
 * - Export use cases, DTOs, port interfaces, DI tokens and presentation screens.
 * - Never export infrastructure adapters; they are wired in `src/core/di` only.
 * Phase 2 (Sprint 2): core-dev adds the domain functions it implements (factories, edits,
 * `flattenRoutine`, `estimateDuration`, templates, …) in the domain sections; ui-dev adds
 * presentation exports (editor screens) in the presentation section only.
 */

// Domain: routine tree (S0-21)
export {
  parseBlockId,
  parseExerciseStepId,
  parseRestStepId,
  type Block,
  type BlockId,
  type ExerciseMode,
  type ExerciseSet,
  type ExerciseStep,
  type ExerciseStepId,
  type RestStep,
  type RestStepId,
  type Routine,
  type RoutineNode,
  type RoutineNodeId,
  type SetTarget,
} from './domain/routine';

// Domain: routine validation (S0-22)
export {
  validateRoutine,
  type NodePath,
  type RoutineValidationCode,
  type RoutineValidationError,
  type RoutineValidationIssue,
  type ValidatedRoutine,
} from './domain/validate-routine';

// Domain: routine builder (Sprint 2, ADR-005)
export {
  createRoutineNodeFactory,
  DEFAULT_BLOCK_ROUNDS,
  DEFAULT_REST_AFTER_SET,
  DEFAULT_REST_BETWEEN_ROUNDS,
  DEFAULT_REST_DURATION,
  DEFAULT_WORK_DURATION,
  defaultExerciseMode,
  defaultExerciseSet,
  type BlockContents,
  type NodeIdSource,
  type RoutineNodeFactory,
} from './domain/routine-node-factory';
export {
  countExerciseSteps,
  exerciseIdsOf,
  locateNode,
  locateNodes,
  type LocatedNode,
} from './domain/routine-iterator';
export {
  addNode,
  addSet,
  changeExercise,
  listMoveDestinations,
  moveNode,
  moveNodeDown,
  moveNodeInto,
  moveNodeUp,
  removeNode,
  removeSet,
  setExerciseMode,
  updateBlock,
  updateRest,
  updateRoutineDetails,
  updateSet,
  type BlockChanges,
  type MoveDestination,
  type MoveTarget,
  type RoutineEditError,
  type RoutineEditErrorCode,
  type SetChanges,
} from './domain/routine-edits';
export {
  normaliseRoutineDetails,
  ROUTINE_LIMITS,
  type RoutineDetailsError,
  type RoutineDetailsErrorCode,
  type RoutineDetailsIssue,
} from './domain/routine-details';
export {
  checkReadiness,
  type RoutineIssue,
  type RoutineReadiness,
  type UnknownExerciseIssue,
} from './domain/routine-readiness';
export { copyRoutine, suggestCopyName } from './domain/routine-copy';
// The step list (S2-01): the Sprint 3 timer consumes these types through this API.
export type {
  PlannedRepsWork,
  PlannedRest,
  PlannedStep,
  PlannedTimedWork,
  PlannedWork,
  RestOrigin,
  RoundPosition,
  SetPosition,
  StepList,
} from './domain/step-list';
export { flattenRoutine } from './domain/flatten-routine';
export {
  ESTIMATED_SECONDS_PER_REP,
  ESTIMATED_UNTIL_DONE_DURATION,
  estimateDuration,
  type DurationEstimate,
} from './domain/duration-estimate';
export {
  BUILT_IN_TEMPLATES,
  createTemplateRegistry,
  defaultTemplateValues,
  previewTemplate,
  type RoutineTemplate,
  type TemplateExerciseSlot,
  type TemplateField,
  type TemplateIssue,
  type TemplateIssueCode,
  type TemplateParametersError,
  type TemplateRegistry,
  type TemplateValue,
  type TemplateValues,
} from './domain/routine-templates';
export { EMOM_DEFAULTS } from './domain/templates/emom';
export { PYRAMID_DEFAULTS } from './domain/templates/pyramid';
export { SUPERSET_DEFAULTS } from './domain/templates/superset';
export { TABATA_DEFAULTS } from './domain/templates/tabata';

// Application: ports, DTOs, errors (S2-10 to S2-13)
export {
  RoutineReaderToken,
  RoutineWriterToken,
  type RoutineReader,
  type RoutineStorageError,
  type RoutineWriter,
  type StoredRoutine,
} from './application/routine-repository';
export type {
  PreviewStep,
  RoutineCheck,
  RoutineExercise,
  RoutineExercises,
  RoutineListItem,
  RoutineListStatus,
  RoutinePreview,
  SaveRoutineResult,
  WorkoutPlan,
} from './application/routine-dtos';
export type {
  CreateExerciseStepError,
  GetWorkoutPlanError,
  ListRoutinesError,
  RoutineExercisesError,
  RoutineLookupError,
  RoutineNotFoundError,
  RoutineNotReadyError,
  SaveRoutineError,
} from './application/routine-errors';

// Application: editor services and use cases (S2-04 to S2-13, ADR-005 §T7)
export {
  RoutineNodeFactoryToken,
  RoutineTemplateRegistryToken,
} from './application/routine-editing';
export { CreateRoutineToken, type CreateRoutine } from './application/create-routine';
export { GetRoutineToken, type GetRoutine } from './application/get-routine';
export { SaveRoutineToken, type SaveRoutine } from './application/save-routine';
export { ListRoutinesToken, type ListRoutines } from './application/list-routines';
export { DuplicateRoutineToken, type DuplicateRoutine } from './application/duplicate-routine';
export { DeleteRoutineToken, type DeleteRoutine } from './application/delete-routine';
export { CheckRoutineToken, type CheckRoutine } from './application/check-routine';
export { PreviewRoutineToken, type PreviewRoutine } from './application/preview-routine';
export {
  CreateExerciseStepToken,
  type CreateExerciseStep,
} from './application/create-exercise-step';

// Application: public use case for the workout module (Sprint 3, S3-03, ADR-006 §T8)
export { GetWorkoutPlanToken, type GetWorkoutPlan } from './application/get-workout-plan';

// Presentation: Routines tab and the routine editor (S2-16 to S2-23)
export { RoutinesScreen } from './presentation/routines-screen';
export { EditRoutineScreen, NewRoutineScreen } from './presentation/routine-editor-screen';
