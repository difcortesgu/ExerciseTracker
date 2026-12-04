import {
  addDurations,
  durationConstant,
  scaleDuration,
  ZERO_DURATION,
  type Duration,
} from '@shared/domain/duration';

import type { PlannedStep, StepList } from './step-list';

/**
 * Estimated total duration of a routine (S2-07, decision Q1), computed **from the step list**
 * (never by a second walk of the tree): exact time of every timed work step and rest, plus an
 * estimate per reps work step.
 *
 * Phase 2 (core-dev, test-first), in this file:
 * - `ESTIMATED_SECONDS_PER_REP = 3`, `ESTIMATED_UNTIL_DONE_DURATION` (30 s) — named constants;
 * - `estimateDuration(steps: StepList): DurationEstimate` — pure. Demo routine: total 468 s, exact
 *   360 s, estimated 108 s, 3 rep-based steps. Properties: total = exact + estimated; adding a step
 *   never decreases the total.
 */
export interface DurationEstimate {
  readonly total: Duration;
  /** Timed work and rests. */
  readonly exact: Duration;
  /** Reps work: reps target × 3 s, or 30 s "until done". `ZERO_DURATION` when there is none. */
  readonly estimated: Duration;
  readonly repBasedStepCount: number;
}

/** Estimated seconds per target rep of a rep-based set (decision Q1). */
export const ESTIMATED_SECONDS_PER_REP = 3;

/** Estimated duration of an "until done" set without a reps target (decision Q1). */
export const ESTIMATED_UNTIL_DONE_DURATION: Duration = durationConstant(30);

const ESTIMATED_DURATION_PER_REP = durationConstant(ESTIMATED_SECONDS_PER_REP);

const NO_ESTIMATE: DurationEstimate = Object.freeze({
  total: ZERO_DURATION,
  exact: ZERO_DURATION,
  estimated: ZERO_DURATION,
  repBasedStepCount: 0,
});

function addStep(estimate: DurationEstimate, step: PlannedStep): DurationEstimate {
  if (step.kind !== 'work-reps') {
    return { ...estimate, exact: addDurations(estimate.exact, step.duration) };
  }
  const guess =
    step.reps === null
      ? ESTIMATED_UNTIL_DONE_DURATION
      : scaleDuration(ESTIMATED_DURATION_PER_REP, step.reps);
  return {
    ...estimate,
    estimated: addDurations(estimate.estimated, guess),
    repBasedStepCount: estimate.repBasedStepCount + 1,
  };
}

/**
 * The estimate of a routine from its step list (S2-07): pure, one pass over the list (never a second
 * walk of the tree, so preview and total always agree).
 */
export function estimateDuration(steps: StepList): DurationEstimate {
  const { exact, estimated, repBasedStepCount } = steps.reduce(addStep, NO_ESTIMATE);
  return Object.freeze({
    total: addDurations(exact, estimated),
    exact,
    estimated,
    repBasedStepCount,
  });
}
