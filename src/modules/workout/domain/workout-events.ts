import type { Duration } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';

import type { FinishReason, StepOutcome } from './engine-state';
import type { EngineStep, TimelineStep } from './timeline';

/**
 * Domain events returned by every engine transition (S3-09, ADR-002 §4): the **Observer** source.
 * The engine returns them in time order, each with the instant it happened at (for a catch-up
 * after a long gap these lie in the past, which lets the application drop stale cues, S3-15).
 * Invariants (property-tested): each `StepStarted` is followed by exactly one `StepCompleted` for
 * the same step before the next `StepStarted`; `WorkoutFinished` is last and emitted once.
 */
export type WorkoutEvent<S extends EngineStep = TimelineStep> =
  | { readonly type: 'WorkoutStarted'; readonly at: Instant }
  | {
      readonly type: 'StepStarted';
      readonly at: Instant;
      readonly stepIndex: number;
      readonly step: S;
      /** The next played step ("Next: Squats"), `null` for the last one. */
      readonly next: S | null;
    }
  | {
      readonly type: 'CountdownTick';
      readonly at: Instant;
      readonly stepIndex: number;
      /** Whole seconds left: 3, 2 or 1 (only those that fit the step, A6). */
      readonly secondsLeft: number;
    }
  | {
      readonly type: 'StepCompleted';
      readonly at: Instant;
      readonly stepIndex: number;
      readonly outcome: StepOutcome;
      /** Running time of the step, pauses excluded. */
      readonly activeDuration: Duration;
    }
  | { readonly type: 'WorkoutPaused'; readonly at: Instant; readonly stepIndex: number }
  | { readonly type: 'WorkoutResumed'; readonly at: Instant; readonly stepIndex: number }
  | { readonly type: 'WorkoutFinished'; readonly at: Instant; readonly reason: FinishReason };

export type WorkoutEventType = WorkoutEvent['type'];
