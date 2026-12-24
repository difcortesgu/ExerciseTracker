import {
  aDemoTimeline,
  aRepsWorkStep,
  aRestTimelineStep,
  aRound,
  aTimeline,
} from '@test/builders/timeline.builder';

import { isPlayedStep, nextPlayedStep, positionOf } from './position';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from './step-kind';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
const demo = aDemoTimeline();

describe('positionOf (S3-08)', () => {
  it('has no position for the lead-in countdown', () => {
    expect(positionOf(demo, 0, registry)).toBeNull();
  });

  it('places Squats of round 2 at "Step 7 of 11 · Round 2/3"', () => {
    expect(positionOf(demo, 7, registry)).toEqual({
      number: 7,
      of: 11,
      rounds: [aRound('circuit', 2, 3)],
      set: null,
    });
  });

  it('shows "Set s/S" for a work step with more than one set', () => {
    const timeline = aTimeline(
      aRepsWorkStep({ set: { number: 1, of: 2 } }),
      aRestTimelineStep({ restOrigin: 'afterSet' }),
      aRepsWorkStep({ set: { number: 2, of: 2 } }),
    );

    expect(positionOf(timeline, 3, registry)).toEqual({
      number: 3,
      of: 3,
      rounds: [],
      set: { number: 2, of: 2 },
    });
    expect(positionOf(timeline, 2, registry)?.set).toBeNull();
  });

  it('lists every enclosing round, outermost first', () => {
    const rounds = [aRound('outer', 2, 2), aRound('inner', 1, 3)];

    expect(positionOf(aTimeline(aRepsWorkStep({ rounds })), 1, registry)?.rounds).toEqual(rounds);
  });
});

describe('played steps (S4-04)', () => {
  it('counts every step but the lead-in countdown as played', () => {
    expect(demo.steps.map((step) => isPlayedStep(step, registry))).toEqual([
      false,
      ...Array.from({ length: 11 }, () => true),
    ]);
  });

  it('finds the next played step after an index', () => {
    const squats = aRepsWorkStep();
    const timeline = aTimeline(aRestTimelineStep(), squats);

    expect(nextPlayedStep(timeline, 0, registry)).toBe(timeline.steps[1]);
    expect(nextPlayedStep(timeline, 1, registry)).toBe(squats);
  });

  it('has no next played step after the last one', () => {
    const timeline = aTimeline(aRepsWorkStep());

    expect(nextPlayedStep(timeline, 1, registry)).toBeNull();
  });
});
