import {
  durationConstant,
  scaleDuration,
  toMilliseconds,
  type Duration,
} from '@shared/domain/duration';
import { addDuration, type Instant } from '@shared/domain/instant';

import type { EngineState, Phase, StepRun } from './engine-state';
import type { EngineStep, Timeline } from './timeline';

/**
 * Time arithmetic on instants and step runs shared by the engine's States (S3-06). Only instants
 * are stored; every duration is derived here, never accumulated, so nothing drifts.
 */

const ONE_MILLISECOND = durationConstant(0.001);

/** A duration of `milliseconds`, never negative. */
export const millisecondsOf = (milliseconds: number): Duration =>
  scaleDuration(ONE_MILLISECOND, Math.max(0, milliseconds));

/** Time from `from` to `to`; zero when `to` is not later. */
export const timeBetween = (from: Instant, to: Instant): Duration => millisecondsOf(to - from);

/** The later of `now` and the last observed instant: the engine never goes back in time. */
export const notBefore = (now: Instant, observedAt: Instant | null): Instant =>
  observedAt !== null && observedAt > now ? observedAt : now;

/** Where a run's planned time starts once its resumed pauses are added. */
export const shiftedStart = (run: StepRun): Instant => addDuration(run.startedAt, run.pausedFor);

/** End instant of a timed step's run (`start + paused + duration`); `null` = waits for Done. */
export const runEnd = (step: EngineStep, run: StepRun): Instant | null =>
  step.duration === null ? null : addDuration(shiftedStart(run), step.duration);

/** Running time of `run` at `at`, pauses excluded. */
export const activeTime = (run: StepRun, at: Instant): Duration =>
  millisecondsOf(at - run.startedAt - toMilliseconds(run.pausedFor));

/** The step at `index`; a run always points into its timeline, anything else is a bug. */
export function stepAt<S extends EngineStep>(timeline: Timeline<S>, index: number): S {
  const step = timeline.steps[index];
  if (step === undefined) throw new Error(`The timeline has no step ${index}.`);
  return step;
}

/** The run of the running or paused step; `at` is `now` while running and the pause instant while paused. */
export interface ActiveRun {
  readonly run: StepRun;
  readonly at: Instant;
}

/** The current run, or `null` while idle or finished. */
export function activeRunOf(phase: Phase, now: Instant): ActiveRun | null {
  if (phase.name === 'paused') return { run: phase.run, at: phase.pausedAt };
  return 'run' in phase ? { run: phase.run, at: now } : null;
}

/** The current run and the last observed instant of a running or paused state (else a bug). */
export function requireActiveRun<S extends EngineStep>(
  state: EngineState<S>,
  now: Instant,
): ActiveRun & { readonly observedAt: Instant } {
  const active = activeRunOf(state.phase, now);
  if (active === null || state.observedAt === null) {
    throw new Error(`The "${state.phase.name}" phase has no running step.`);
  }
  return { ...active, observedAt: state.observedAt };
}

/** A new immutable state with `changes` applied. */
export const evolve = <S extends EngineStep>(
  state: EngineState<S>,
  changes: Partial<EngineState<S>>,
): EngineState<S> => Object.freeze({ ...state, ...changes });
