import type { Duration } from '@shared/domain/duration';

/**
 * Totals of a finished workout for the summary and the workout record (S3-11, S3-20).
 *
 * Phase 2 (core-dev, test-first), in this file:
 * `workoutTotals(state: EngineState, registry: StepKindRegistry): WorkoutTotals` for a `finished`
 * state — `total` = finish − start instant; `work` / `rest` = sum of `activeDuration` of the
 * completions whose kind runs in that phase (lead-in countdown in neither); `paused` =
 * `pausedTotal`.
 */
export interface WorkoutTotals {
  readonly total: Duration;
  readonly work: Duration;
  readonly rest: Duration;
  readonly paused: Duration;
}
