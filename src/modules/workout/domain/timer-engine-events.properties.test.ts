import * as fc from 'fast-check';

import { aCommandScript } from '@test/builders/engine-script.arbitrary';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import { anEngine, runScript, scriptEnd, type ScriptEntry } from '@test/support/workout-engine';

import type { WorkoutEvent } from './workout-events';

/**
 * Event properties of the timer engine (S3-09, ADR-002 §4): the Observer source stays well formed
 * over random timelines and random command scripts.
 */

const engine = anEngine();

const LONG_GAP_SECONDS = 1000;

/** A script, half of the time followed by a long gap so that more runs reach the end. */
const aScriptThatMayRunOut = (): fc.Arbitrary<readonly ScriptEntry[]> =>
  fc
    .tuple(aCommandScript(), fc.boolean())
    .map(([script, runOut]) =>
      runOut
        ? [...script, { action: 'advance' as const, at: scriptEnd(script) + LONG_GAP_SECONDS }]
        : script,
    );

/** Steps never overlap: every step event lies between the StepStarted and StepCompleted of its step. */
function expectWellNested(events: readonly WorkoutEvent[]): void {
  events.reduce<number | null>((open, event) => {
    if (event.type === 'StepStarted') {
      expect(open).toBeNull();
      return event.stepIndex;
    }
    if (event.type === 'StepCompleted') {
      expect(event.stepIndex).toBe(open);
      return null;
    }
    if ('stepIndex' in event) expect(event.stepIndex).toBe(open);
    if (event.type === 'WorkoutFinished' && event.reason === 'completed') expect(open).toBeNull();
    return open;
  }, null);
}

describe('timer engine event properties (S3-09)', () => {
  it('follows each StepStarted by exactly one StepCompleted of that step before the next', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aScriptThatMayRunOut(), (timeline, script) => {
        const { events } = runScript(engine, timeline, script);

        expectWellNested(events);
      }),
    );
  });

  it('emits WorkoutFinished once, as the last event, exactly when the workout is finished', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aScriptThatMayRunOut(), (timeline, script) => {
        const { events, final } = runScript(engine, timeline, script);
        const finishedAt = events.flatMap((event, index) =>
          event.type === 'WorkoutFinished' ? [index] : [],
        );

        expect(finishedAt).toEqual(final.phase.name === 'finished' ? [events.length - 1] : []);
      }),
    );
  });

  it('returns the events in time order', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aScriptThatMayRunOut(), (timeline, script) => {
        const { events } = runScript(engine, timeline, script);

        events.slice(1).forEach((event, index) => {
          expect(event.at).toBeGreaterThanOrEqual(events[index]?.at ?? event.at);
        });
      }),
    );
  });
});
