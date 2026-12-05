/**
 * **Strategy + Registry** for step kinds (S3-04, ADR-002 §2, ADR-006 §T3). Everything the engine
 * needs to know about how a kind behaves comes from its strategy; the engine, position and progress
 * code contain no `switch` or `if` on `step.kind`. A new kind (AMRAP) is one more strategy in the
 * registry passed to `createTimerEngine`; tests register an extra fake kind the same way.
 *
 * Timing itself is not per kind: a step with a `duration` ends at `start + duration + paused time`,
 * a step with `duration: null` waits for Done (`EngineStep`, `timeline.ts`).
 *
 * Phase 2 (core-dev, test-first), in this file:
 * - `createStepKindRegistry(strategies: readonly StepKindStrategy[]): StepKindRegistry` — frozen;
 *   a duplicate kind is a programmer error (throws at creation); `strategyFor` of an unregistered
 *   kind throws (a timeline is only ever played with the registry it was built for).
 * - `BUILT_IN_STEP_KINDS: readonly StepKindStrategy[]` — `countdown`, `work-timed`, `work-reps`,
 *   `rest`, with the flags documented on each field below.
 */

/** The phase a running step of this kind puts the player in (S3-06 phases). */
export type RunningPhaseName = 'countdown' | 'work' | 'rest';

export interface StepKindStrategy {
  /** The `EngineStep.kind` this strategy describes. */
  readonly kind: string;
  /** countdown → `countdown`; work-timed, work-reps → `work`; rest → `rest`. */
  readonly runningPhase: RunningPhaseName;
  /** Whether `done` completes a running step of this kind (only `work-reps`, Q5/A5). */
  readonly completesOnDone: boolean;
  /** Whether `CountdownTick` 3-2-1 is emitted in the last seconds (every timed kind, A6). */
  readonly emitsCountdownTicks: boolean;
  /** Whether completing or skipping it produces a set log (work kinds, S3-10). */
  readonly needsSetLog: boolean;
  /**
   * Whether it is a played step: counted in "Step n of N" and progress, a target of Back, and
   * possible as "next". `false` only for the lead-in countdown (S3-04, S3-07, S3-08).
   */
  readonly isPlayedStep: boolean;
}

/** **Registry** of step-kind strategies, looked up by `EngineStep.kind`. */
export interface StepKindRegistry {
  strategyFor(kind: string): StepKindStrategy;
}
