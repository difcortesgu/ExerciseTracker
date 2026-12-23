import type { EngineState } from '@modules/workout/domain/engine-state';
import type { PlayerCommandType } from '@modules/workout/domain/player-commands';
import {
  BUILT_IN_STEP_KINDS,
  createStepKindRegistry,
  type StepKindStrategy,
} from '@modules/workout/domain/step-kind';
import { createTimerEngine } from '@modules/workout/domain/timer-engine';
import type { TimerEngine, Transition } from '@modules/workout/domain/timer-engine';
import type { EngineStep, Timeline } from '@modules/workout/domain/timeline';
import { instantFromEpochMilliseconds, type Instant } from '@shared/domain/instant';

import { unwrap } from './unwrap';

/**
 * Helpers for timer engine tests (S3-06 to S3-09): instants as seconds after a fixed start, an
 * engine over the built-in kinds (plus extra test kinds), and applying a script of commands.
 */

/** 2026-01-01T00:00:00.000Z, the `FakeClock` default. */
export const T0_EPOCH_MILLISECONDS = 1_767_225_600_000;

/** The instant `seconds` after T0 (fractions allowed). */
export const at = (seconds: number): Instant =>
  unwrap(instantFromEpochMilliseconds(T0_EPOCH_MILLISECONDS + Math.round(seconds * 1000)));

/** Seconds after T0 of `instant` (readable assertions). */
export const secondsAfterStart = (instant: Instant): number =>
  (instant - T0_EPOCH_MILLISECONDS) / 1000;

export const anEngine = (...extraKinds: readonly StepKindStrategy[]): TimerEngine =>
  createTimerEngine(createStepKindRegistry([...BUILT_IN_STEP_KINDS, ...extraKinds]));

/** One command of a script: its type and the instant (seconds after T0) it is applied at. */
export type ScriptedCommand = readonly [PlayerCommandType, number];

/** Applies `script` in order from `state`; every command must be accepted. */
export function play<S extends EngineStep>(
  engine: TimerEngine,
  state: EngineState<S>,
  script: readonly ScriptedCommand[],
): Transition<S> {
  return script.reduce<Transition<S>>(
    (previous, [type, seconds]) => {
      const next = unwrap(engine.apply(previous.state, { type }, at(seconds)));
      return { state: next.state, events: [...previous.events, ...next.events] };
    },
    { state, events: [] },
  );
}

/** A state of `timeline` started at T0 and then driven by `script`. */
export function started<S extends EngineStep>(
  engine: TimerEngine,
  timeline: Timeline<S>,
  script: readonly ScriptedCommand[] = [],
): EngineState<S> {
  return play(engine, engine.idle(timeline), [['start', 0], ...script]).state;
}
