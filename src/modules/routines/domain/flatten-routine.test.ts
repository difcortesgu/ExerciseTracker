import { toSeconds } from '@shared/domain/duration';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { aBlock, anExerciseStep, aRestStep, aRoutine, aSet } from '@test/builders/routine.builder';
import { unwrap } from '@test/support/unwrap';

import { flattenRoutine } from './flatten-routine';
import type { Routine } from './routine';
import type { PlannedStep } from './step-list';
import { validateRoutine } from './validate-routine';

const flatten = (routine: Routine) => flattenRoutine(unwrap(validateRoutine(routine)));

/** A compact, readable form of a step: "work-timed pushups 40s" / "rest betweenRounds 90s". */
function describeStep(step: PlannedStep): string {
  const rounds = step.rounds.map(({ number, of }) => `${number}/${of}`).join(' ');
  const where = rounds === '' ? '' : ` @${rounds}`;
  switch (step.kind) {
    case 'work-timed':
      return `timed ${step.exerciseId} ${toSeconds(step.duration)}s set ${step.set.number}/${step.set.of}${where}`;
    case 'work-reps':
      return `reps ${step.exerciseId} ${step.reps ?? 'until done'} set ${step.set.number}/${step.set.of}${where}`;
    case 'rest':
      return `rest ${step.restOrigin} ${toSeconds(step.duration)}s${where}`;
  }
}

const describeAll = (routine: Routine) => flatten(routine).map(describeStep);

describe('flattenRoutine (S2-06, ADR-005 §1)', () => {
  it('flattens the demo routine into the 11 steps of demo 3', () => {
    expect(describeAll(aDemoRoutine())).toEqual([
      'timed pushups 40s set 1/1 @1/3',
      'rest standalone 20s @1/3',
      'reps bodyweight-squat 12 set 1/1 @1/3',
      'rest betweenRounds 90s @1/3',
      'timed pushups 40s set 1/1 @2/3',
      'rest standalone 20s @2/3',
      'reps bodyweight-squat 12 set 1/1 @2/3',
      'rest betweenRounds 90s @2/3',
      'timed pushups 40s set 1/1 @3/3',
      'rest standalone 20s @3/3',
      'reps bodyweight-squat 12 set 1/1 @3/3',
    ]);
  });

  it('carries the round of every enclosing repeating block, outermost first', () => {
    const routine = aRoutine()
      .with(
        aBlock()
          .withId('outer')
          .repeat(2)
          .with(
            aBlock()
              .withId('middle')
              .with(aBlock().withId('inner').repeat(2).with(anExerciseStep().forExercise('x'))),
          ),
      )
      .build();

    const steps = flatten(routine);

    expect(steps.map((step) => step.rounds)).toEqual([
      [
        { blockId: 'outer', number: 1, of: 2 },
        { blockId: 'inner', number: 1, of: 2 },
      ],
      expect.anything(),
      [
        { blockId: 'outer', number: 1, of: 2 },
        { blockId: 'inner', number: 2, of: 2 },
      ],
      expect.anything(),
      [
        { blockId: 'outer', number: 2, of: 2 },
        { blockId: 'inner', number: 1, of: 2 },
      ],
      expect.anything(),
      [
        { blockId: 'outer', number: 2, of: 2 },
        { blockId: 'inner', number: 2, of: 2 },
      ],
    ]);
  });

  it('puts the rest between rounds only between rounds, and none when it is 0 s', () => {
    const routine = aRoutine()
      .with(
        aBlock()
          .repeat(2)
          .restBetweenRounds(30)
          .with(anExerciseStep().forExercise('a').withSets(aSet().restAfter(0))),
        aBlock()
          .repeat(2)
          .restBetweenRounds(0)
          .with(anExerciseStep().forExercise('b').withSets(aSet().restAfter(0))),
      )
      .build();

    expect(describeAll(routine)).toEqual([
      'reps a 10 set 1/1 @1/2',
      'rest betweenRounds 30s @1/2',
      'reps a 10 set 1/1 @2/2',
      'reps b 10 set 1/1 @1/2',
      'reps b 10 set 1/1 @2/2',
    ]);
  });

  it('emits one work step per set, each followed by its rest after when above 0 s', () => {
    const routine = aRoutine()
      .with(
        anExerciseStep()
          .forExercise('a')
          .withSets(
            aSet().reps(12).restAfter(60),
            aSet().reps(10).restAfter(0),
            aSet().reps(8).restAfter(45),
          ),
        aRestStep().duration(120),
      )
      .build();

    expect(describeAll(routine)).toEqual([
      'reps a 12 set 1/3',
      'rest afterSet 60s',
      'reps a 10 set 2/3',
      'reps a 8 set 3/3',
      'rest afterSet 45s',
      'rest standalone 120s',
    ]);
  });

  it('drops a rest after a set when nothing follows it, but always keeps a standalone rest', () => {
    const endsWithSet = aRoutine()
      .with(anExerciseStep().forExercise('a').withSets(aSet().restAfter(60)))
      .build();
    const endsWithRest = aRoutine()
      .with(
        anExerciseStep().forExercise('a').withSets(aSet().restAfter(0)),
        aRestStep().duration(30),
      )
      .build();

    expect(describeAll(endsWithSet)).toEqual(['reps a 10 set 1/1']);
    expect(describeAll(endsWithRest)).toEqual(['reps a 10 set 1/1', 'rest standalone 30s']);
  });

  it('keeps a rest after a set when a between-rounds rest follows it (both were configured)', () => {
    const routine = aRoutine()
      .with(
        aBlock()
          .repeat(2)
          .restBetweenRounds(90)
          .with(anExerciseStep().forExercise('a').withSets(aSet().restAfter(60))),
      )
      .build();

    expect(describeAll(routine)).toEqual([
      'reps a 10 set 1/1 @1/2',
      'rest afterSet 60s @1/2',
      'rest betweenRounds 90s @1/2',
      'reps a 10 set 1/1 @2/2',
    ]);
  });

  it('gives a timed work step its duration and keeps its reps target for display (EMOM)', () => {
    const [work] = flatten(
      aRoutine()
        .with(
          anExerciseStep()
            .forExercise('a')
            .timed()
            .withSets(aSet().reps(15).duration(60).restAfter(0)),
        )
        .build(),
    );

    expect(work).toMatchObject({ kind: 'work-timed', target: { reps: 15 } });
    expect(work?.kind === 'work-timed' && toSeconds(work.duration)).toBe(60);
  });

  it('gives a reps work step its reps target or null for "until done", and no duration', () => {
    const steps = flatten(
      aRoutine()
        .with(
          anExerciseStep()
            .forExercise('a')
            .withSets(aSet().reps(12).duration(30).restAfter(0), aSet().withoutReps().restAfter(0)),
        )
        .build(),
    );

    expect(steps).toEqual([
      expect.objectContaining({ kind: 'work-reps', reps: 12 }),
      expect.objectContaining({ kind: 'work-reps', reps: null }),
    ]);
    expect(steps[0]).not.toHaveProperty('duration');
  });

  it('carries the origin of every step: path, exercise step and rest node', () => {
    const steps = flatten(aDemoRoutine());

    expect(steps[0]).toMatchObject({
      path: [0, 0],
      exerciseStepId: 'pushups-step',
      exerciseId: 'pushups',
    });
    expect(steps[1]).toMatchObject({
      path: [0, 1],
      restOrigin: 'standalone',
      restStepId: 'rest-20',
    });
    expect(steps[3]).toMatchObject({ path: [0], restOrigin: 'betweenRounds', restStepId: null });
  });

  it('gives a rest after a set the path of its exercise step and no rest node', () => {
    const steps = flatten(
      aRoutine()
        .with(anExerciseStep().forExercise('a').withSets(aSet().restAfter(30), aSet().restAfter(0)))
        .build(),
    );

    expect(steps[1]).toMatchObject({
      kind: 'rest',
      restOrigin: 'afterSet',
      path: [0],
      restStepId: null,
    });
  });

  it('returns a frozen list of frozen steps', () => {
    const steps = flatten(aDemoRoutine());

    expect(Object.isFrozen(steps)).toBe(true);
    steps.forEach((step) => {
      expect(Object.isFrozen(step)).toBe(true);
      expect(Object.isFrozen(step.rounds)).toBe(true);
    });
  });
});
