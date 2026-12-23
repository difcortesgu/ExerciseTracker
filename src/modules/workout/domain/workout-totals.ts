import { addDurations, ZERO_DURATION, type Duration } from '@shared/domain/duration';

import type { EngineState, StepCompletion } from './engine-state';
import { stepAt, timeBetween } from './engine-support';
import type { RunningPhaseName, StepKindRegistry } from './step-kind';
import type { EngineStep } from './timeline';

/** Totals of a finished workout for the summary and the workout record (S3-11, S3-20). */
export interface WorkoutTotals {
  readonly total: Duration;
  readonly work: Duration;
  readonly rest: Duration;
  readonly paused: Duration;
}

/**
 * `total` = finish − start instant; `work` / `rest` = active time of the completions whose kind
 * runs in that phase (the lead-in countdown is in neither); `paused` = all resumed pauses.
 * Asking before the workout is finished is a programmer error.
 */
export function workoutTotals<S extends EngineStep>(
  state: EngineState<S>,
  registry: StepKindRegistry,
): WorkoutTotals {
  const { phase, startedAt } = state;
  if (phase.name !== 'finished' || startedAt === null) {
    throw new Error(`Workout totals are only known once the workout is finished (${phase.name}).`);
  }
  const activeIn = (runningPhase: RunningPhaseName): Duration =>
    state.completions
      .filter((completion) => phaseOf(state, completion, registry) === runningPhase)
      .reduce((sum, completion) => addDurations(sum, completion.activeDuration), ZERO_DURATION);

  return Object.freeze({
    total: timeBetween(startedAt, phase.at),
    work: activeIn('work'),
    rest: activeIn('rest'),
    paused: state.pausedTotal,
  });
}

const phaseOf = <S extends EngineStep>(
  state: EngineState<S>,
  completion: StepCompletion,
  registry: StepKindRegistry,
): RunningPhaseName =>
  registry.strategyFor(stepAt(state.timeline, completion.stepIndex).kind).runningPhase;
