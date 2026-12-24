import * as fc from 'fast-check';

import { anAdvanceOnlyScript, aCommandScript } from '@test/builders/engine-script.arbitrary';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import {
  aDemoTimeline,
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimeline,
} from '@test/builders/timeline.builder';
import { afterScript, anEngine, at, runScript, started } from '@test/support/workout-engine';

import { upcomingPhaseChanges } from './upcoming-phase-changes';

const engine = anEngine();
const LIMIT = 50;

// 0 Get ready 5 s (0-5) · 1 Pushups 40 s (5-45) · 2 Rest 20 s (45-65) · 3 Squats reps (65-)
const demo = aDemoTimeline();

describe('upcomingPhaseChanges (S4-11, ADR-007 §5)', () => {
  it('lists each upcoming step start until an open-ended step, with its instant', () => {
    const state = started(engine, demo);

    expect(upcomingPhaseChanges(state, at(1), LIMIT)).toEqual([
      { kind: 'stepStarted', at: at(5), stepIndex: 1, step: demo.steps[1] },
      { kind: 'stepStarted', at: at(45), stepIndex: 2, step: demo.steps[2] },
      { kind: 'stepStarted', at: at(65), stepIndex: 3, step: demo.steps[3] },
    ]);
  });

  it('ends with the finish of a timeline of timed steps', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 10 }), aRestTimelineStep({ seconds: 5 }));

    expect(upcomingPhaseChanges(started(engine, timeline), at(0), LIMIT)).toEqual([
      { kind: 'stepStarted', at: at(5), stepIndex: 1, step: timeline.steps[1] },
      { kind: 'stepStarted', at: at(15), stepIndex: 2, step: timeline.steps[2] },
      { kind: 'finished', at: at(20) },
    ]);
  });

  it('plans nothing during an open-ended step (its end is the user’s)', () => {
    const timeline = aTimeline(aRepsWorkStep(), aTimedWorkStep());
    const state = started(engine, timeline, [['skip', 1]]);

    expect(upcomingPhaseChanges(state, at(2), LIMIT)).toEqual([]);
  });

  it('shifts the current step by its resumed pauses', () => {
    const state = started(engine, demo, [
      ['pause', 2],
      ['resume', 12],
    ]);

    expect(upcomingPhaseChanges(state, at(13), LIMIT)[0]?.at).toBe(at(15));
  });

  it('drops changes at or before now', () => {
    expect(upcomingPhaseChanges(started(engine, demo), at(45), LIMIT)).toEqual([
      { kind: 'stepStarted', at: at(65), stepIndex: 3, step: demo.steps[3] },
    ]);
  });

  it('has nothing left when the whole timeline lies before now (state not yet advanced)', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 10 }));

    expect(upcomingPhaseChanges(started(engine, timeline), at(60), LIMIT)).toEqual([]);
  });

  it('stops at the limit', () => {
    expect(upcomingPhaseChanges(started(engine, demo), at(0), 2)).toHaveLength(2);
  });

  it.each([
    ['idle', engine.idle(demo)],
    ['paused', started(engine, demo, [['pause', 2]])],
    ['finished', started(engine, demo, [['end', 2]])],
  ])('is empty while %s', (_case, state) => {
    expect(upcomingPhaseChanges(state, at(3), LIMIT)).toEqual([]);
  });

  describe('properties', () => {
    it('lists strictly increasing instants, all after now', () => {
      fc.assert(
        fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
          const { final } = runScript(engine, timeline, script);
          const now = afterScript(script, 0);

          const instants = upcomingPhaseChanges(final, now, LIMIT).map(({ at: when }) => when);

          instants.forEach((when, index) => {
            expect(when).toBeGreaterThan(index === 0 ? now : (instants[index - 1] ?? now));
          });
        }),
      );
    });

    it('matches the engine’s own phase boundaries when time just passes', () => {
      fc.assert(
        fc.property(aWorkoutTimeline(), anAdvanceOnlyScript(), (timeline, script) => {
          const { final } = runScript(engine, timeline, script);
          const now = afterScript(script, 0);

          upcomingPhaseChanges(final, now, LIMIT).forEach((change) => {
            const { events } = engine.advanceTo(final, change.at);
            const last = events
              .filter(({ type }) => type === 'StepStarted' || type === 'WorkoutFinished')
              .at(-1);
            expect(last).toMatchObject(
              change.kind === 'finished'
                ? { type: 'WorkoutFinished', at: change.at }
                : { type: 'StepStarted', at: change.at, stepIndex: change.stepIndex },
            );
          });
        }),
      );
    });
  });
});
