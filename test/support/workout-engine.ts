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
import type { WorkoutEvent } from '@modules/workout/domain/workout-events';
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

/** What a property-test script does at one instant: a player command, or just let time pass. */
export type ScriptAction = PlayerCommandType | 'advance';

/** One entry of a random script: the action and the instant (seconds after T0) it happens at. */
export interface ScriptEntry {
  readonly action: ScriptAction;
  readonly at: number;
}

/** The state after one script entry and the instant it was reached at. */
export interface ScriptSnapshot<S extends EngineStep> {
  readonly entry: ScriptEntry;
  readonly state: EngineState<S>;
  readonly now: Instant;
  /** `false` when the command was rejected (the state is then only advanced to `now`). */
  readonly accepted: boolean;
}

export interface ScriptRun<S extends EngineStep> {
  readonly final: EngineState<S>;
  /** Every event of the run, in the order the engine returned them. */
  readonly events: readonly WorkoutEvent<S>[];
  /** One snapshot per entry, the leading `start` at T0 included. */
  readonly snapshots: readonly ScriptSnapshot<S>[];
}

/**
 * Plays a random script over `timeline` from `start` at T0 (S3-06 to S3-09 properties). Unlike
 * `play`, a rejected command does not fail the run: the state is advanced to its instant (as the
 * display ticker would) and the run goes on, like a player tapping a button that is not offered.
 */
export function runScript<S extends EngineStep>(
  engine: TimerEngine,
  timeline: Timeline<S>,
  script: readonly ScriptEntry[],
): ScriptRun<S> {
  const step = (run: ScriptRun<S>, entry: ScriptEntry): ScriptRun<S> => {
    const now = at(entry.at);
    const applied =
      entry.action === 'advance'
        ? { ok: true as const, value: engine.advanceTo(run.final, now) }
        : engine.apply(run.final, { type: entry.action }, now);
    const transition = applied.ok ? applied.value : engine.advanceTo(run.final, now);
    return {
      final: transition.state,
      events: [...run.events, ...transition.events],
      snapshots: [...run.snapshots, { entry, state: transition.state, now, accepted: applied.ok }],
    };
  };
  return [{ action: 'start' as const, at: 0 }, ...script].reduce(step, {
    final: engine.idle(timeline),
    events: [],
    snapshots: [],
  });
}

/** The instant (seconds after T0) of the last entry of `script`; T0 for an empty script. */
export const scriptEnd = (script: readonly ScriptEntry[]): number => script.at(-1)?.at ?? 0;

/** The instant `gapMilliseconds` after `script` ends. */
export const afterScript = (script: readonly ScriptEntry[], gapMilliseconds: number): Instant =>
  at(scriptEnd(script) + gapMilliseconds / 1000);
