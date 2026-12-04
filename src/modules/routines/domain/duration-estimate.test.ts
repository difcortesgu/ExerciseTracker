import * as fc from 'fast-check';

import { durationEquals, toMilliseconds, toSeconds, ZERO_DURATION } from '@shared/domain/duration';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { aValidRoutine } from '@test/builders/routine.arbitrary';
import { anExerciseStep, aRestStep, aRoutine, aSet } from '@test/builders/routine.builder';
import { unwrap } from '@test/support/unwrap';

import {
  ESTIMATED_SECONDS_PER_REP,
  ESTIMATED_UNTIL_DONE_DURATION,
  estimateDuration,
} from './duration-estimate';
import { flattenRoutine } from './flatten-routine';
import type { Routine } from './routine';
import { validateRoutine } from './validate-routine';

const stepsOf = (routine: Routine) => flattenRoutine(unwrap(validateRoutine(routine)));

const inSeconds = (routine: Routine) => {
  const { total, exact, estimated, repBasedStepCount } = estimateDuration(stepsOf(routine));
  return {
    total: toSeconds(total),
    exact: toSeconds(exact),
    estimated: toSeconds(estimated),
    repBasedStepCount,
  };
};

describe('estimateDuration (S2-07, decision Q1)', () => {
  it('names its estimates: 3 s per target rep, 30 s for "until done"', () => {
    expect(ESTIMATED_SECONDS_PER_REP).toBe(3);
    expect(toSeconds(ESTIMATED_UNTIL_DONE_DURATION)).toBe(30);
  });

  it('estimates the demo routine at 468 s: 360 s exact + 108 s for 3 rep-based steps', () => {
    expect(inSeconds(aDemoRoutine())).toEqual({
      total: 468,
      exact: 360,
      estimated: 108,
      repBasedStepCount: 3,
    });
  });

  it('is exact for timed steps and rests only', () => {
    const routine = aRoutine()
      .with(
        anExerciseStep().timed().withSets(aSet().withoutReps().duration(40).restAfter(20)),
        aRestStep().duration(30),
      )
      .build();

    expect(inSeconds(routine)).toEqual({
      total: 90,
      exact: 90,
      estimated: 0,
      repBasedStepCount: 0,
    });
    expect(estimateDuration(stepsOf(routine)).estimated).toBe(ZERO_DURATION);
  });

  it('counts R × 3 s for a reps target and 30 s for "until done"', () => {
    const routine = aRoutine()
      .with(
        anExerciseStep().withSets(aSet().reps(10).restAfter(0), aSet().withoutReps().restAfter(0)),
      )
      .build();

    expect(inSeconds(routine)).toEqual({
      total: 60,
      exact: 0,
      estimated: 60,
      repBasedStepCount: 2,
    });
  });

  it('is zero for an empty step list', () => {
    expect(estimateDuration([])).toEqual({
      total: ZERO_DURATION,
      exact: ZERO_DURATION,
      estimated: ZERO_DURATION,
      repBasedStepCount: 0,
    });
  });

  it('returns a frozen estimate', () => {
    expect(Object.isFrozen(estimateDuration(stepsOf(aDemoRoutine())))).toBe(true);
  });

  it('always has total = exact + estimated (property)', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        const { total, exact, estimated } = estimateDuration(stepsOf(routine));

        expect(toMilliseconds(total)).toBeCloseTo(
          toMilliseconds(exact) + toMilliseconds(estimated),
          3,
        );
      }),
    );
  });

  it('never decreases when a step is added (property)', () => {
    fc.assert(
      fc.property(aValidRoutine(), aValidRoutine(), fc.nat(), (routine, other, pick) => {
        const steps = stepsOf(routine);
        const extra = stepsOf(other);
        const added = extra[pick % extra.length];
        const before = estimateDuration(steps).total;

        const after = estimateDuration(added === undefined ? steps : [...steps, added]).total;

        expect(
          toMilliseconds(after) >= toMilliseconds(before) || durationEquals(after, before),
        ).toBe(true);
      }),
    );
  });
});
