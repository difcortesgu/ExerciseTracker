import type { Duration } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';

import type { CommandLog } from './player-commands';
import type { RunningPhaseName } from './step-kind';
import type { EngineStep, Timeline, TimelineStep } from './timeline';

/**
 * Immutable state of the timer engine (S3-06, ADR-006 §T1). Only instants are stored; remaining,
 * elapsed, progress and totals are computed from them and a `now` (ADR-002 §1).
 */

export type PhaseName = 'idle' | RunningPhaseName | 'paused' | 'finished';

/** `completed`: the last step ended (or was skipped/done); `ended`: End workout (Q9). */
export type FinishReason = 'completed' | 'ended';

/**
 * The current run of one step. A timed step ends at `startedAt + duration + pausedFor`
 * (`pausedFor` = pauses already resumed within this run); Back and restart start a new run.
 */
export interface StepRun {
  readonly stepIndex: number;
  readonly startedAt: Instant;
  readonly pausedFor: Duration;
}

export type Phase =
  | { readonly name: 'idle' }
  /** Running a step; `name` is its kind's `runningPhase` (Strategy, `step-kind.ts`). */
  | { readonly name: RunningPhaseName; readonly run: StepRun }
  | { readonly name: 'paused'; readonly run: StepRun; readonly pausedAt: Instant }
  | { readonly name: 'finished'; readonly reason: FinishReason; readonly at: Instant };

/** `completed`: time over or Done; `skipped`: Skip (a skipped work step is logged as skipped). */
export type StepOutcome = 'completed' | 'skipped';

/** One finished run of a step, in order; a step played again after Back appears again. */
export interface StepCompletion {
  readonly stepIndex: number;
  readonly outcome: StepOutcome;
  readonly startedAt: Instant;
  readonly endedAt: Instant;
  readonly activeDuration: Duration;
}

export interface EngineState<S extends EngineStep = TimelineStep> {
  readonly timeline: Timeline<S>;
  readonly phase: Phase;
  /** Instant of the `start` command; `null` while idle. */
  readonly startedAt: Instant | null;
  /** The last instant the state was advanced to (ticks and idempotence); `null` while idle. */
  readonly observedAt: Instant | null;
  readonly commandLog: CommandLog;
  readonly completions: readonly StepCompletion[];
  /** Sum of all resumed pauses of the workout (the open pause is added when read at `now`). */
  readonly pausedTotal: Duration;
}

/** Time of the current step at `now` (S3-06, S3-17); presentation only formats it. */
export type StepTiming =
  | { readonly mode: 'none' }
  | {
      readonly mode: 'countdown';
      readonly remaining: Duration;
      readonly elapsed: Duration;
      readonly total: Duration;
    }
  | { readonly mode: 'elapsed'; readonly elapsed: Duration };
