import * as fc from 'fast-check';

import { toMilliseconds } from '@shared/domain/duration';
import { aValidRoutine } from '@test/builders/routine.arbitrary';
import { aRestStep } from '@test/builders/routine.builder';
import { unwrap } from '@test/support/unwrap';

import { flattenRoutine } from './flatten-routine';
import type { Routine, RoutineNode } from './routine';
import type { StepList } from './step-list';
import { validateRoutine } from './validate-routine';

const flatten = (routine: Routine) => flattenRoutine(unwrap(validateRoutine(routine)));

/** Test oracle (independent of the implementation): work steps the tree should produce. */
const expectedWorkSteps = (node: RoutineNode): number => {
  switch (node.kind) {
    case 'block':
      return node.repeat * node.children.reduce((sum, child) => sum + expectedWorkSteps(child), 0);
    case 'exercise':
      return node.sets.length;
    case 'rest':
      return 0;
  }
};

/** Test oracle: milliseconds of timed work and rests, before dropping a trailing rest after a set. */
const expectedTimedMilliseconds = (node: RoutineNode): number => {
  switch (node.kind) {
    case 'block':
      return (
        node.repeat *
          node.children.reduce((sum, child) => sum + expectedTimedMilliseconds(child), 0) +
        (node.repeat - 1) * toMilliseconds(node.restBetweenRounds)
      );
    case 'exercise':
      return node.sets.reduce(
        (sum, set) =>
          sum +
          toMilliseconds(set.restAfter) +
          (node.mode === 'timed' && set.target.duration !== undefined
            ? toMilliseconds(set.target.duration)
            : 0),
        0,
      );
    case 'rest':
      return toMilliseconds(node.duration);
  }
};

const timedMilliseconds = (steps: StepList): number =>
  steps.reduce(
    (sum, step) => sum + (step.kind === 'work-reps' ? 0 : toMilliseconds(step.duration)),
    0,
  );

/** Ending with a standalone rest means no rest after a set is dropped at the end. */
const endingWithRest = (routine: Routine): Routine => ({
  ...routine,
  root: { ...routine.root, children: [...routine.root.children, aRestStep().duration(5).build()] },
});

describe('flattenRoutine properties (ADR-002 §2)', () => {
  it('emits Σ sets × product of the enclosing rounds work steps', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        const workSteps = flatten(routine).filter((step) => step.kind !== 'rest');

        expect(workSteps).toHaveLength(expectedWorkSteps(routine.root));
      }),
    );
  });

  it('lasts Σ durations × enclosing rounds (rests between rounds once fewer) when nothing is dropped', () => {
    fc.assert(
      fc.property(aValidRoutine().map(endingWithRest), (routine) => {
        expect(timedMilliseconds(flatten(routine))).toBeCloseTo(
          expectedTimedMilliseconds(routine.root),
          3,
        );
      }),
    );
  });

  it('only ever drops the trailing rest after a set', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        const steps = flatten(routine);
        const dropped = expectedTimedMilliseconds(routine.root) - timedMilliseconds(steps);
        const last = steps.at(-1);

        expect(dropped).toBeGreaterThanOrEqual(-1e-6);
        expect(last?.kind === 'rest' && last.restOrigin === 'afterSet').toBe(false);
      }),
    );
  });

  it('never emits a step of zero duration', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        flatten(routine).forEach((step) => {
          expect(step.kind === 'work-reps' || toMilliseconds(step.duration) > 0).toBe(true);
        });
      }),
    );
  });

  it('is deterministic', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        expect(flatten(routine)).toEqual(flatten(routine));
      }),
    );
  });
});
