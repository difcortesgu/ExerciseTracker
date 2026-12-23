import { toMilliseconds, toSeconds } from '@shared/domain/duration';
import { addDuration, type Instant } from '@shared/domain/instant';

import type { StepRun } from './engine-state';
import { millisecondsOf, shiftedStart } from './engine-support';
import type { StepKindStrategy } from './step-kind';
import type { EngineStep } from './timeline';
import { COUNTDOWN_TICK_WINDOW } from './workout-constants';
import type { WorkoutEvent } from './workout-events';

/**
 * 3-2-1 `CountdownTick`s of a timed step (S3-09, A6, ADR-006 §1 "ticks without counting"): the
 * tick for *k* seconds left lies at `end − k s` of the current run. An advance emits the ticks in
 * `(observedAt, now]`; a step's start emits the tick that lies exactly at its start (a step of
 * exactly 3 s ticks "3" as it starts). Pauses shift the run's end, so a tick is never repeated or
 * lost across a pause; ticks that do not fit a short step are never produced.
 */

const MILLISECONDS_PER_SECOND = 1000;

/** 3, 2, 1 for a 3 s window. */
const SECONDS_LEFT = Array.from(
  { length: toSeconds(COUNTDOWN_TICK_WINDOW) },
  (_, offset) => toSeconds(COUNTDOWN_TICK_WINDOW) - offset,
);

export interface TickedRun<S extends EngineStep> {
  readonly step: S;
  readonly run: StepRun;
  readonly strategy: StepKindStrategy;
}

type Tick = Extract<WorkoutEvent, { type: 'CountdownTick' }>;

function ticksOf<S extends EngineStep>({ step, run, strategy }: TickedRun<S>): readonly Tick[] {
  const { duration } = step;
  if (duration === null || !strategy.emitsCountdownTicks) return [];
  return SECONDS_LEFT.filter(
    (secondsLeft) => secondsLeft * MILLISECONDS_PER_SECOND <= toMilliseconds(duration),
  ).map((secondsLeft) => ({
    type: 'CountdownTick',
    at: addDuration(
      shiftedStart(run),
      millisecondsOf(toMilliseconds(duration) - secondsLeft * MILLISECONDS_PER_SECOND),
    ),
    stepIndex: run.stepIndex,
    secondsLeft,
  }));
}

/** The ticks of `target` that lie in `(after, upTo]`. */
export const ticksBetween = <S extends EngineStep>(
  target: TickedRun<S>,
  after: Instant,
  upTo: Instant,
): readonly Tick[] => ticksOf(target).filter((tick) => tick.at > after && tick.at <= upTo);

/** The tick that lies exactly at the start of a fresh run (`k` = its duration), if any. */
export const ticksAtStart = <S extends EngineStep>(target: TickedRun<S>): readonly Tick[] =>
  ticksOf(target).filter((tick) => tick.at === target.run.startedAt);
