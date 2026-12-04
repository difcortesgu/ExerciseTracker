import { anEstimate } from '@test/builders/routine-dtos.builder';

import {
  estimatedPartText,
  exerciseCountText,
  listTotalText,
  problemCountText,
  routineDisplayName,
  totalText,
} from './routine-texts';

const timedOnly = anEstimate().seconds({ exact: 230, estimated: 0, repBasedStepCount: 0 });

describe('routine texts (presentation only; numbers come from the use cases)', () => {
  it('names an unnamed routine "Untitled routine" (S2-11, S2-16)', () => {
    expect(routineDisplayName('')).toBe('Untitled routine');
    expect(routineDisplayName('Demo circuit')).toBe('Demo circuit');
  });

  it('says "about" for a total that includes rep-based estimates (D1)', () => {
    expect(totalText(anEstimate().build())).toBe('about 7 min 48 s');
  });

  it('gives an exact total without "about" when every step is timed (S2-07)', () => {
    expect(totalText(timedOnly.build())).toBe('3 min 50 s');
  });

  it('explains the estimated part (S2-07, S2-23)', () => {
    expect(estimatedPartText(anEstimate().build())).toBe(
      '1 min 48 s estimated for 3 rep-based sets',
    );
    expect(
      estimatedPartText(
        anEstimate().seconds({ exact: 0, estimated: 30, repBasedStepCount: 1 }).build(),
      ),
    ).toBe('30 s estimated for 1 rep-based set');
    expect(estimatedPartText(timedOnly.build())).toBeNull();
  });

  it('rounds the list total to minutes ("about 8 min", S2-16)', () => {
    expect(listTotalText(anEstimate().build())).toBe('about 8 min');
    expect(listTotalText(timedOnly.build())).toBe('4 min');
    expect(
      listTotalText(
        anEstimate().seconds({ exact: 20, estimated: 0, repBasedStepCount: 0 }).build(),
      ),
    ).toBe('20 s');
  });

  it('counts problems and exercises in words', () => {
    expect(problemCountText(1)).toBe('1 problem');
    expect(problemCountText(3)).toBe('3 problems');
    expect(exerciseCountText(1)).toBe('1 exercise');
    expect(exerciseCountText(0)).toBe('0 exercises');
  });
});
