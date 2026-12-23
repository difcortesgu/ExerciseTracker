import * as fc from 'fast-check';

import { addDurations, toMilliseconds, ZERO_DURATION } from '@shared/domain/duration';
import {
  aCommandScript,
  aGapMilliseconds,
  aScriptAction,
} from '@test/builders/engine-script.arbitrary';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import {
  afterScript,
  anEngine,
  at,
  runScript,
  scriptEnd,
  secondsAfterStart,
  type ScriptAction,
} from '@test/support/workout-engine';
import { unwrap } from '@test/support/unwrap';

import type { EngineState } from './engine-state';
import { PLAYER_COMMAND_TYPES } from './player-commands';

/**
 * Command properties of the timer engine (S3-07, ADR-002 §3/§5) over random timelines and random
 * scripts of every player command, legal or not for the phase it meets.
 */

const engine = anEngine();

/** Scripts without End, so a finished workout has completed every run it started. */
const withoutEnd = aScriptAction().filter((action): action is ScriptAction => action !== 'end');

const LONG_GAP_SECONDS = 1000;

/** Lets the workout run out: resumes a pause and taps Done on an open-ended step, until finished. */
const playToTheEnd = (state: EngineState, seconds: number): EngineState => {
  if (state.phase.name === 'finished') return state;
  const now = at(seconds);
  const advanced = engine.advanceTo(state, now).state;
  const command = advanced.phase.name === 'paused' ? 'resume' : 'done';
  const applied = engine.apply(advanced, { type: command }, now);
  return playToTheEnd(applied.ok ? applied.value.state : advanced, seconds + LONG_GAP_SECONDS);
};

const workoutTime = (state: EngineState): number =>
  state.phase.name === 'finished' && state.startedAt !== null
    ? state.phase.at - state.startedAt
    : Number.NaN;

describe('timer engine command properties (S3-07)', () => {
  it('rebuilds the same state by replaying the command log from idle', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const { final } = runScript(engine, timeline, script);

        const replayed = unwrap(engine.replay(timeline, final.commandLog));

        expect(engine.advanceTo(replayed, final.observedAt ?? at(0)).state).toEqual(final);
      }),
    );
  });

  it('never counts paused time as active time: active time + paused time = workout time', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(withoutEnd), (timeline, script) => {
        const { final } = runScript(engine, timeline, script);
        const finished = playToTheEnd(final, scriptEnd(script));

        const active = finished.completions.reduce(
          (sum, { activeDuration }) => addDurations(sum, activeDuration),
          ZERO_DURATION,
        );

        expect(toMilliseconds(active) + toMilliseconds(finished.pausedTotal)).toBe(
          workoutTime(finished),
        );
      }),
    );
  });

  it('freezes the step timing while paused', () => {
    fc.assert(
      fc.property(
        aWorkoutTimeline(),
        aCommandScript(),
        aGapMilliseconds(),
        (timeline, script, gap) => {
          const { snapshots } = runScript(engine, timeline, script);

          snapshots
            .filter(({ state }) => state.phase.name === 'paused')
            .forEach(({ state, now }) => {
              const later = at(secondsAfterStart(now) + gap / 1000);
              expect(engine.timing(state, later)).toEqual(engine.timing(state, now));
            });
        },
      ),
    );
  });

  it('rejects exactly the commands the phase does not allow, with an error and no change', () => {
    fc.assert(
      fc.property(
        aWorkoutTimeline(),
        aCommandScript(),
        fc.constantFrom(...PLAYER_COMMAND_TYPES),
        aGapMilliseconds(),
        (timeline, script, type, gap) => {
          const { final } = runScript(engine, timeline, script);
          const now = afterScript(script, gap);
          const before = structuredClone(final);
          const allowed = engine.allowedCommands(engine.advanceTo(final, now).state).has(type);

          const result = engine.apply(final, { type }, now);

          expect(result.ok).toBe(allowed);
          expect(result.ok ? null : result.error.code).toBe(
            allowed ? null : 'workout.commandNotAllowed',
          );
          expect(final).toEqual(before);
        },
      ),
    );
  });
});
