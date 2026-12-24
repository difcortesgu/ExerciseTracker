import { toMilliseconds } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';

import type { EngineState, StepTiming } from './engine-state';
import { activeRunOf, activeTime, millisecondsOf, stepAt } from './engine-support';
import { isPlayedStep } from './position';
import type { StepKindRegistry } from './step-kind';
import type { EngineStep } from './timeline';

/**
 * Readings of an engine state that is already advanced to `now` (S3-06 timing, S3-08 progress):
 * computed from instants only, never stored.
 */

/** Remaining / elapsed time of the current step at `now`, pauses excluded. */
export function timingAt<S extends EngineStep>(state: EngineState<S>, now: Instant): StepTiming {
  const active = activeRunOf(state.phase, now);
  if (active === null) return { mode: 'none' };
  const elapsed = activeTime(active.run, active.at);
  const { duration } = stepAt(state.timeline, active.run.stepIndex);
  if (duration === null) return { mode: 'elapsed', elapsed };
  const total = toMilliseconds(duration);
  const done = Math.min(toMilliseconds(elapsed), total);
  return {
    mode: 'countdown',
    remaining: millisecondsOf(total - done),
    elapsed: millisecondsOf(done),
    total: duration,
  };
}

/**
 * Progress 0–1 at `now` (A4): (played steps before the current one + elapsed fraction of the
 * current timed played step) / played steps; an open-ended step counts 0 until done; `1` once
 * finished (the engine answers an `ended` workout with the progress at its end instant).
 */
export function progressAt<S extends EngineStep>(
  state: EngineState<S>,
  now: Instant,
  registry: StepKindRegistry,
): number {
  const isPlayed = (step: S) => isPlayedStep(step, registry);
  const playedCount = state.timeline.steps.filter(isPlayed).length;
  if (state.phase.name === 'finished') return 1;
  const active = activeRunOf(state.phase, now);
  if (active === null || playedCount === 0) return 0;
  const before = state.timeline.steps.slice(0, active.run.stepIndex).filter(isPlayed).length;
  const step = stepAt(state.timeline, active.run.stepIndex);
  const fraction =
    step.duration !== null && isPlayed(step)
      ? toMilliseconds(activeTime(active.run, active.at)) / toMilliseconds(step.duration)
      : 0;
  return (before + Math.min(1, fraction)) / playedCount;
}
