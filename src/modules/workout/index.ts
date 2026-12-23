/**
 * Public API of the `workout` module. Other modules, `app/` routes and the composition root
 * may import this module only through this file (enforced by eslint-plugin-boundaries).
 *
 * Rules (docs/ENGINEERING_STANDARDS.md §1.3, ADR-001):
 * - Re-exports only (`export … from`); no logic here (enforced by lint).
 * - Export use cases, DTOs, port interfaces, DI tokens and presentation screens.
 * - Never export infrastructure adapters; they are wired in `src/core/di` only.
 * Phase 2 (Sprint 3, ADR-006): core-dev adds the domain functions it implements
 * (`createTimeline`, `createStepKindRegistry`, `BUILT_IN_STEP_KINDS`, `createTimerEngine`,
 * `positionOf`, `loggedFieldsOf`, `validateSetLogValues`, `DEFAULT_PREFILL_CHAIN`, …) and the
 * use-case factories needed by `src/core/di` in their sections; ui-dev adds presentation exports
 * (the Workout tab and player screens) in the presentation section only.
 */

// Domain: named defaults (Sprint 3)
export {
  BACK_RESTART_THRESHOLD,
  COUNTDOWN_TICK_WINDOW,
  MAX_LOGGED_REPS,
  PRE_START_COUNTDOWN,
  RPE_MAX,
  RPE_MIN,
  RPE_STEP,
} from './domain/workout-constants';

// Domain: timeline, step kinds, engine (S3-04 to S3-09, ADR-006 §T1/§T3)
export type {
  CountdownStep,
  EngineStep,
  PlanNodeId,
  PlayedStep,
  RepsWorkStep,
  RestOrigin,
  RestStep,
  RoundPosition,
  SetPosition,
  StepKind,
  StepOrigin,
  TimedWorkStep,
  Timeline,
  TimelineExercise,
  TimelineStep,
  WorkStep,
  WorkTarget,
} from './domain/timeline';
export type { RunningPhaseName, StepKindRegistry, StepKindStrategy } from './domain/step-kind';
export type {
  EngineState,
  FinishReason,
  Phase,
  PhaseName,
  StepCompletion,
  StepOutcome,
  StepRun,
  StepTiming,
} from './domain/engine-state';
export type {
  CommandLog,
  CommandNotAllowedError,
  PlayerCommand,
  PlayerCommandType,
  RecordedCommand,
} from './domain/player-commands';
export type { WorkoutEvent, WorkoutEventType } from './domain/workout-events';
export type { TimerEngine, Transition } from './domain/timer-engine';
export type { StepPosition } from './domain/position';
export type { WorkoutTotals } from './domain/workout-totals';
export { createTimeline } from './domain/timeline';
export { BUILT_IN_STEP_KINDS, createStepKindRegistry } from './domain/step-kind';
export { createTimerEngine } from './domain/timer-engine';
export { positionOf } from './domain/position';

// Domain: set logs and prefill (S3-10, ADR-006 §T7)
export type {
  CompletedSetLog,
  InvalidSetLogError,
  LoggedField,
  SetLog,
  SetLogIssue,
  SetLogIssueReason,
  SetLogOrigin,
  SetLogValues,
  SkippedSetLog,
} from './domain/set-log';
export type { PrefillContext, PrefillStrategy } from './domain/set-log-prefill';
export { EMPTY_SET_LOG_VALUES, loggedFieldsOf, validateSetLogValues } from './domain/set-log';
export { DEFAULT_PREFILL_CHAIN } from './domain/set-log-prefill';

// Application: ports (implemented in workout/infrastructure, wired in src/core/di)
export {
  AudioCuePlayerToken,
  type AudioCuePlayer,
  type CueSound,
} from './application/audio-cue-player';
export { SpeechSynthesizerToken, type SpeechSynthesizer } from './application/speech-synthesizer';
export {
  HapticFeedbackToken,
  type HapticFeedback,
  type HapticPattern,
} from './application/haptic-feedback';
export { ScreenKeepAwakeToken, type ScreenKeepAwake } from './application/screen-keep-awake';
export { TickerToken, type Ticker } from './application/ticker';

// Application: services, events, configuration (ADR-006 §T2 to §T6)
export {
  PrefillChainToken,
  StepKindRegistryToken,
  TimerEngineToken,
} from './application/workout-services';
export {
  WorkoutCueSubscribersToken,
  type DeliveryContext,
  type WorkoutEventBus,
  type WorkoutEventSubscriber,
} from './application/workout-event-bus';
export type { SessionEvent, SessionLifecycleEvent } from './application/session-events';
export { DISPLAY_TICK_INTERVAL, STALE_CUE_THRESHOLD } from './application/workout-timing';

// Application: session, DTOs, errors, use cases (S3-11)
export type {
  CueOutputError,
  LogSetError,
  StartWorkoutError,
  UnknownSetLogError,
  WorkoutAlreadyRunningError,
} from './application/workout-errors';
export type {
  CompletedSetLogEntry,
  SetLogEntry,
  WorkoutNotice,
  WorkoutSnapshot,
} from './application/workout-snapshot';
export type { WorkoutRecord } from './application/workout-record';
export type { WorkoutSession, WorkoutSessionDependencies } from './application/workout-session';
export {
  createStartWorkout,
  StartWorkoutToken,
  type StartWorkout,
  type StartWorkoutDependencies,
} from './application/start-workout';
export type { WorkoutSessionInput } from './application/create-workout-session';
export type { CueOutput } from './application/workout-errors';

// Presentation: Workout tab (S3-16) and the player route (S3-17 to S3-20)
export { WorkoutScreen } from './presentation/workout-screen';
export { WorkoutPlayerScreen } from './presentation/player-screen';
