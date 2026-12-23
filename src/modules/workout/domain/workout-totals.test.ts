import { toSeconds } from '@shared/domain/duration';
import { aDemoTimeline } from '@test/builders/timeline.builder';
import { anEngine, started } from '@test/support/workout-engine';

import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from './step-kind';
import { workoutTotals } from './workout-totals';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
const engine = anEngine();
const demo = aDemoTimeline();

describe('workoutTotals (S3-11, S3-20)', () => {
  it('sums work, rest and paused time of a finished workout; the countdown is in neither', () => {
    const state = started(engine, demo, [
      ['pause', 15],
      ['resume', 25],
      ['done', 90],
      ['end', 100],
    ]);

    const totals = workoutTotals(state, registry);

    expect(toSeconds(totals.total)).toBe(100);
    expect(toSeconds(totals.paused)).toBe(10);
    expect(toSeconds(totals.work)).toBe(40 + 15);
    expect(toSeconds(totals.rest)).toBe(20);
  });

  it('is only known once the workout is finished (programmer error otherwise)', () => {
    expect(() => workoutTotals(started(engine, demo), registry)).toThrow(/finished/);
  });
});
