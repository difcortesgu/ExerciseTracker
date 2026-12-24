import {
  addDurations,
  toMilliseconds,
  ZERO_DURATION,
  type Duration,
} from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';
import { ok } from '@shared/domain/result';

import { ticksAtStart } from './countdown-ticks';
import type { EngineState, FinishReason, Phase, StepOutcome, StepRun } from './engine-state';
import {
  activeTime,
  evolve,
  requireActiveRun,
  timeBetween,
  type ActiveRun,
} from './engine-support';
import type { CommandHandler, PhaseContext } from './phase-states';
import { isPlayedStep } from './position';
import type { StepKindRegistry } from './step-kind';
import type { Transition } from './timer-engine';
import { stepAfter, type EngineStep, type Timeline } from './timeline';
import { BACK_RESTART_THRESHOLD } from './workout-constants';

/**
 * The moves the phase **States** share (S3-06, S3-07): start a step, complete a run, finish, and
 * the Skip / Back / End handlers that work the same from a running and a paused step (only the
 * mode the next step starts in differs). Every move returns a `Transition` with its events.
 */

/** Whether a step that starts now runs or stays paused (Skip / Back while paused, S3-07). */
export type StepMode = 'running' | 'paused';

/** The events of `first`, then those of the transition `next` builds from its state. */
export function then<S extends EngineStep>(
  first: Transition<S>,
  next: (state: EngineState<S>) => Transition<S>,
): Transition<S> {
  const second = next(first.state);
  return { state: second.state, events: [...first.events, ...second.events] };
}

export function finish<S extends EngineStep>(
  state: EngineState<S>,
  reason: FinishReason,
  at: Instant,
): Transition<S> {
  return {
    state: evolve(state, {
      phase: Object.freeze({ name: 'finished', reason, at }),
      observedAt: at,
    }),
    events: [{ type: 'WorkoutFinished', at, reason }],
  };
}

/** Starts step `index` at `at` (its full duration), or finishes as completed past the last step. */
export function startStep<S extends EngineStep>(
  state: EngineState<S>,
  index: number,
  at: Instant,
  mode: StepMode,
  { registry }: PhaseContext,
): Transition<S> {
  const step = state.timeline.steps[index];
  if (step === undefined) return finish(state, 'completed', at);
  const run: StepRun = Object.freeze({ stepIndex: index, startedAt: at, pausedFor: ZERO_DURATION });
  const strategy = registry.strategyFor(step.kind);
  const phase: Phase = Object.freeze(
    mode === 'running'
      ? { name: strategy.runningPhase, run }
      : { name: 'paused' as const, run, pausedAt: at },
  );
  return {
    state: evolve(state, { phase, observedAt: at }),
    events: [
      { type: 'StepStarted', at, stepIndex: index, step, next: stepAfter(state.timeline, index) },
      ...ticksAtStart({ step, run, strategy }),
    ],
  };
}

/** Records the end of `run` as `outcome` at `endedAt`. */
export function completeRun<S extends EngineStep>(
  state: EngineState<S>,
  run: StepRun,
  outcome: StepOutcome,
  endedAt: Instant,
  activeDuration: Duration,
): Transition<S> {
  const completion = Object.freeze({
    stepIndex: run.stepIndex,
    outcome,
    startedAt: run.startedAt,
    endedAt,
    activeDuration,
  });
  return {
    state: evolve(state, { completions: Object.freeze([...state.completions, completion]) }),
    events: [
      { type: 'StepCompleted', at: endedAt, stepIndex: run.stepIndex, outcome, activeDuration },
    ],
  };
}

/** Adds a pause that ended now (the open pause of a paused state that moves on) to the total. */
const withPause = <S extends EngineStep>(state: EngineState<S>, pause: Duration): EngineState<S> =>
  evolve(state, { pausedTotal: addDurations(state.pausedTotal, pause) });

/** Leaves the current run as skipped at `now` and starts `targetOf(run)` in `mode`. */
function leaveRun<S extends EngineStep>(
  state: EngineState<S>,
  now: Instant,
  context: PhaseContext,
  mode: StepMode,
  targetOf: (active: ActiveRun) => number,
): Transition<S> {
  const active = requireActiveRun(state, now);
  const resumed = withPause(state, timeBetween(active.at, now));
  return then(
    completeRun(resumed, active.run, 'skipped', now, activeTime(active.run, active.at)),
    (left) => startStep(left, targetOf(active), now, mode, context),
  );
}

/** The last played step before `index`, or `index` itself when there is none (S3-07, Q7). */
function previousPlayedStep<S extends EngineStep>(
  timeline: Timeline<S>,
  index: number,
  registry: StepKindRegistry,
): number {
  const previous = timeline.steps
    .slice(0, index)
    .findLastIndex((step) => isPlayedStep(step, registry));
  return previous < 0 ? index : previous;
}

/** Skip: the next step starts now (S3-07). */
export const skipFrom =
  (mode: StepMode): CommandHandler =>
  (state, now, context) =>
    ok(leaveRun(state, now, context, mode, ({ run }) => run.stepIndex + 1));

/** Back: within `BACK_RESTART_THRESHOLD` the previous played step, else a restart (Q7). */
export const backFrom =
  (mode: StepMode): CommandHandler =>
  (state, now, context) =>
    ok(
      leaveRun(state, now, context, mode, ({ run, at }) =>
        toMilliseconds(activeTime(run, at)) < toMilliseconds(BACK_RESTART_THRESHOLD)
          ? previousPlayedStep(state.timeline, run.stepIndex, context.registry)
          : run.stepIndex,
      ),
    );

/** End workout: finished as ended now; an open pause counts as paused time (Q9). */
export const endWorkout: CommandHandler = (state, now) => {
  const { at } = requireActiveRun(state, now);
  return ok(finish(withPause(state, timeBetween(at, now)), 'ended', now));
};
