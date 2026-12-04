import { aSet } from '@test/builders/routine.builder';

import { setFields } from './set-fields';

const target = (build: ReturnType<typeof aSet>) => build.build().target;

describe('setFields — which target fields a set row offers (S2-20, A12)', () => {
  it('timed mode always offers the work duration', () => {
    expect(setFields('timed', [], target(aSet().withoutReps()))).toEqual([
      { field: 'workDuration', tracked: true },
    ]);
  });

  it('reps mode always offers reps (empty = until done)', () => {
    expect(setFields('reps', [], target(aSet().withoutReps()))).toEqual([
      { field: 'reps', tracked: true },
    ]);
  });

  it('adds a field for each other metric the exercise tracks, in a fixed order', () => {
    expect(
      setFields(
        'reps',
        ['distance', 'weight', 'time', 'reps', 'rpe'],
        target(aSet().withoutReps()),
      ),
    ).toEqual([
      { field: 'reps', tracked: true },
      { field: 'duration', tracked: true },
      { field: 'weight', tracked: true },
      { field: 'distance', tracked: true },
    ]);
    expect(setFields('timed', ['reps', 'weight'], target(aSet().withoutReps()))).toEqual([
      { field: 'workDuration', tracked: true },
      { field: 'reps', tracked: true },
      { field: 'weight', tracked: true },
    ]);
  });

  it('keeps showing a target for a metric the exercise no longer tracks, marked as such', () => {
    expect(setFields('reps', ['reps'], target(aSet().reps(10).weight(60, 'kg')))).toEqual([
      { field: 'reps', tracked: true },
      { field: 'weight', tracked: false },
    ]);
    expect(setFields('timed', ['time'], target(aSet().reps(8).duration(60)))).toEqual([
      { field: 'workDuration', tracked: true },
      { field: 'reps', tracked: false },
    ]);
  });

  it('shows a duration target in reps mode when one is set', () => {
    expect(
      setFields('reps', ['reps'], target(aSet().reps(5).duration(30).distance(400, 'm'))),
    ).toEqual([
      { field: 'reps', tracked: true },
      { field: 'duration', tracked: false },
      { field: 'distance', tracked: false },
    ]);
  });
});
