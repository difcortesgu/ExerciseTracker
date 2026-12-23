import * as fc from 'fast-check';

import { toMilliseconds } from '@shared/domain/duration';
import {
  aCommandScript,
  aGapMilliseconds,
  anIncreasingInstantSequence,
} from '@test/builders/engine-script.arbitrary';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import {
  afterScript,
  anEngine,
  at,
  runScript,
  type ScriptSnapshot,
} from '@test/support/workout-engine';
import { unwrap } from '@test/support/unwrap';

import type { EngineState } from './engine-state';
import type { Timeline, TimelineStep } from './timeline';

/**
 * Timing properties of the timer engine (S3-06, ADR-002 §1) over random timelines, increasing
 * instants and random command scripts. Command and event properties: `timer-engine-commands` and
 * `timer-engine-events.properties.test.ts`.
 */

const engine = anEngine();

const runOf = (state: EngineState) => ('run' in state.phase ? state.phase.run : null);

/** Neighbouring pairs of `items`. */
const neighbours = <T>(items: readonly T[]): readonly (readonly [T, T])[] =>
  items.flatMap((item, index) => {
    const next = items[index + 1];
    return next === undefined ? [] : [[item, next] as const];
  });

const sameRun = (first: ScriptSnapshot<TimelineStep>, second: ScriptSnapshot<TimelineStep>) => {
  const [a, b] = [runOf(first.state), runOf(second.state)];
  return a !== null && b !== null && a.stepIndex === b.stepIndex && a.startedAt === b.startedAt;
};

const remainingOf = ({ state, now }: ScriptSnapshot<TimelineStep>): number | null => {
  const timing = engine.timing(state, now);
  return timing.mode === 'countdown' ? toMilliseconds(timing.remaining) : null;
};

/**
 * Plays `timeline` with no pause or skip: time passes through `instants`, and every rep-based step
 * gets Done the instant it starts. Those instants are computed from the timeline alone (the sum of
 * the timed durations before the step), not read back from the engine.
 */
function playWithDoneAtOnce(timeline: Timeline, instants: readonly number[]): EngineState {
  const { doneAt } = timeline.steps.reduce<{ elapsed: number; doneAt: readonly number[] }>(
    ({ elapsed, doneAt: taps }, step) =>
      step.duration === null
        ? { elapsed, doneAt: [...taps, elapsed / 1000] }
        : { elapsed: elapsed + toMilliseconds(step.duration), doneAt: taps },
    { elapsed: 0, doneAt: [] },
  );
  const actions = [
    ...instants.map((seconds) => ({ seconds, done: false })),
    ...doneAt.map((seconds) => ({ seconds, done: true })),
  ].sort((first, second) => first.seconds - second.seconds);
  const started = unwrap(engine.apply(engine.idle(timeline), { type: 'start' }, at(0))).state;
  return actions.reduce(
    (state, { seconds, done }) =>
      done
        ? unwrap(engine.apply(state, { type: 'done' }, at(seconds))).state
        : engine.advanceTo(state, at(seconds)).state,
    started,
  );
}

describe('timer engine timing properties (S3-06)', () => {
  it('never lets the remaining time of a step run increase', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const { snapshots } = runScript(engine, timeline, script);

        neighbours(snapshots)
          .filter(([first, second]) => sameRun(first, second))
          .forEach(([first, second]) => {
            expect(remainingOf(second) ?? 0).toBeLessThanOrEqual(remainingOf(first) ?? 0);
          });
      }),
    );
  });

  it('keeps elapsed + remaining equal to the duration of a timed step', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const { snapshots } = runScript(engine, timeline, script);

        snapshots.forEach(({ state, now }) => {
          const timing = engine.timing(state, now);
          const run = runOf(engine.advanceTo(state, now).state);
          const duration = run === null ? null : timeline.steps[run.stepIndex]?.duration;
          if (timing.mode !== 'countdown' || duration === null || duration === undefined) return;
          expect(toMilliseconds(timing.elapsed) + toMilliseconds(timing.remaining)).toBe(
            toMilliseconds(duration),
          );
        });
      }),
    );
  });

  it('gives the same result when advancing to the same instant twice (idempotent)', () => {
    fc.assert(
      fc.property(
        aWorkoutTimeline(),
        aCommandScript(),
        aGapMilliseconds(),
        (timeline, script, gap) => {
          const { final } = runScript(engine, timeline, script);
          const now = afterScript(script, gap);

          const once = engine.advanceTo(final, now);
          const twice = engine.advanceTo(once.state, now);

          expect(twice).toEqual({ state: once.state, events: [] });
        },
      ),
    );
  });

  it('reaches the same state through t1 as straight to t2, with the events split', () => {
    fc.assert(
      fc.property(
        aWorkoutTimeline(),
        aCommandScript(),
        aGapMilliseconds(),
        aGapMilliseconds(),
        (timeline, script, firstGap, secondGap) => {
          const { final } = runScript(engine, timeline, script);
          const [t1, t2] = [
            afterScript(script, firstGap),
            afterScript(script, firstGap + secondGap),
          ];

          const viaT1 = engine.advanceTo(final, t1);
          const thenT2 = engine.advanceTo(viaT1.state, t2);
          const straight = engine.advanceTo(final, t2);

          expect(thenT2.state).toEqual(straight.state);
          expect([...viaT1.events, ...thenT2.events]).toEqual(straight.events);
        },
      ),
    );
  });

  it('lasts exactly the sum of the timed durations without pauses or skips and with Done at once', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), anIncreasingInstantSequence(), (timeline, instants) => {
        const timedSum = timeline.steps.reduce(
          (sum, { duration }) => sum + (duration === null ? 0 : toMilliseconds(duration)),
          0,
        );
        const played = playWithDoneAtOnce(timeline, instants);

        const { state } = engine.advanceTo(played, at(timedSum / 1000 + 1));

        expect(state.phase).toEqual({
          name: 'finished',
          reason: 'completed',
          at: at(timedSum / 1000),
        });
      }),
    );
  });

  it('keeps the current step index and every event step index inside the timeline', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const { snapshots, events } = runScript(engine, timeline, script);
        const indexes = [
          ...snapshots.flatMap(({ state }) => runOf(state)?.stepIndex ?? []),
          ...events.flatMap((event) => ('stepIndex' in event ? [event.stepIndex] : [])),
        ];

        indexes.forEach((index) => {
          expect(index).toBeGreaterThanOrEqual(0);
          expect(index).toBeLessThan(timeline.steps.length);
        });
      }),
    );
  });
});
