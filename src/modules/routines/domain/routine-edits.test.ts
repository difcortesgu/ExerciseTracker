import { durationConstant, toSeconds } from '@shared/domain/duration';
import { createWeight } from '@shared/domain/weight';
import { anEditFixture } from '@test/builders/edit-fixture';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { blockIdOf, exerciseStepIdOf, restStepIdOf } from '@test/builders/routine-ids';
import { anExerciseStep, aRestStep, aRoutine, aSet } from '@test/builders/routine.builder';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import type { Block, ExerciseStep, RestStep, Routine, RoutineNode } from './routine';
import {
  addNode,
  addSet,
  changeExercise,
  removeNode,
  removeSet,
  setExerciseMode,
  updateBlock,
  updateRest,
  updateRoutineDetails,
  updateSet,
} from './routine-edits';
import { DEFAULT_WORK_DURATION } from './routine-node-factory';
import { locateNode } from './routine-iterator';
import { validateRoutine } from './validate-routine';

const nodeById = (routine: Routine, raw: string): RoutineNode | undefined =>
  locateNode(routine, blockIdOf(raw))?.node;

const blockById = (routine: Routine, raw: string): Block => {
  const node = nodeById(routine, raw);
  if (node?.kind !== 'block') throw new Error(`No block ${raw}`);
  return node;
};

const stepById = (routine: Routine, raw: string): ExerciseStep => {
  const node = nodeById(routine, raw);
  if (node?.kind !== 'exercise') throw new Error(`No exercise step ${raw}`);
  return node;
};

const restById = (routine: Routine, raw: string): RestStep => {
  const node = nodeById(routine, raw);
  if (node?.kind !== 'rest') throw new Error(`No rest ${raw}`);
  return node;
};

const childIds = (block: Block): readonly string[] => block.children.map(({ id }) => id);

const kg = (value: number) => unwrap(createWeight(value, 'kg'));

const NEW_REST = aRestStep().withId('new-rest').duration(45).build();

describe('addNode', () => {
  it('appends the node as the last child of the target block', () => {
    const edited = unwrap(addNode(anEditFixture(), blockIdOf('inner'), NEW_REST));

    expect(childIds(blockById(edited, 'inner'))).toEqual(['lunges', 'new-rest']);
  });

  it('adds to the top level through the root id', () => {
    const edited = unwrap(addNode(anEditFixture(), blockIdOf('root'), NEW_REST));

    expect(childIds(edited.root).at(-1)).toBe('new-rest');
  });

  it('leaves the original unchanged and shares every untouched subtree', () => {
    const original = anEditFixture();
    const snapshot = JSON.stringify(original);

    const edited = unwrap(addNode(original, blockIdOf('inner'), NEW_REST));

    expect(JSON.stringify(original)).toBe(snapshot);
    expect(edited).not.toBe(original);
    expect(edited.root).not.toBe(original.root);
    expect(nodeById(edited, 'pushups')).toBe(nodeById(original, 'pushups'));
    expect(nodeById(edited, 'squats')).toBe(nodeById(original, 'squats'));
    expect(nodeById(edited, 'cooldown')).toBe(nodeById(original, 'cooldown'));
    expect(nodeById(edited, 'lunges')).toBe(nodeById(original, 'lunges'));
  });

  it('returns frozen blocks and children along the edited branch', () => {
    const edited = unwrap(addNode(anEditFixture(), blockIdOf('inner'), NEW_REST));

    expect(Object.isFrozen(edited)).toBe(true);
    expect(Object.isFrozen(edited.root.children)).toBe(true);
    expect(Object.isFrozen(blockById(edited, 'inner'))).toBe(true);
  });

  it('fails with routines.nodeNotFound for an unknown block id', () => {
    expect(unwrapErr(addNode(anEditFixture(), blockIdOf('missing'), NEW_REST))).toMatchObject({
      code: 'routines.nodeNotFound',
      details: { id: 'missing' },
    });
  });

  it('fails with routines.nodeNotFound when the id is not a block', () => {
    expect(unwrapErr(addNode(anEditFixture(), blockIdOf('rest'), NEW_REST)).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('removeNode', () => {
  it('removes a node with its whole subtree', () => {
    const edited = unwrap(removeNode(anEditFixture(), blockIdOf('circuit')));

    expect(childIds(edited.root)).toEqual(['pushups', 'rest', 'cooldown']);
    expect(nodeById(edited, 'lunges')).toBeUndefined();
  });

  it('removes a nested leaf and shares the rest', () => {
    const original = anEditFixture();

    const edited = unwrap(removeNode(original, exerciseStepIdOf('lunges')));

    expect(blockById(edited, 'inner').children).toEqual([]);
    expect(nodeById(edited, 'squats')).toBe(nodeById(original, 'squats'));
  });

  it('refuses to remove the root with routines.cannotRemoveRoot', () => {
    expect(unwrapErr(removeNode(anEditFixture(), blockIdOf('root')))).toMatchObject({
      code: 'routines.cannotRemoveRoot',
      details: { id: 'root' },
    });
  });

  it('fails with routines.nodeNotFound for an unknown id', () => {
    expect(unwrapErr(removeNode(anEditFixture(), restStepIdOf('missing'))).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('updateBlock', () => {
  it('changes only the given fields of the block', () => {
    const edited = unwrap(
      updateBlock(anEditFixture(), blockIdOf('circuit'), { repeat: 5, label: 'Main' }),
    );

    expect(blockById(edited, 'circuit')).toMatchObject({ repeat: 5, label: 'Main' });
    expect(toSeconds(blockById(edited, 'circuit').restBetweenRounds)).toBe(90);
  });

  it('changes the rest between rounds', () => {
    const edited = unwrap(
      updateBlock(anEditFixture(), blockIdOf('circuit'), {
        restBetweenRounds: durationConstant(30),
      }),
    );

    expect(toSeconds(blockById(edited, 'circuit').restBetweenRounds)).toBe(30);
  });

  it('keeps the children of the updated block', () => {
    const original = anEditFixture();

    const edited = unwrap(updateBlock(original, blockIdOf('circuit'), { repeat: 2 }));

    expect(blockById(edited, 'circuit').children).toBe(blockById(original, 'circuit').children);
  });

  it('updates the root block', () => {
    const edited = unwrap(updateBlock(anEditFixture(), blockIdOf('root'), { label: 'Top' }));

    expect(edited.root.label).toBe('Top');
  });

  it('stores invalid rounds for drafts and leaves reporting them to validateRoutine', () => {
    const edited = unwrap(updateBlock(anEditFixture(), blockIdOf('circuit'), { repeat: 0 }));
    const validation = validateRoutine(edited);

    expect(blockById(edited, 'circuit').repeat).toBe(0);
    expect(validation.ok ? [] : validation.error.issues).toEqual([
      expect.objectContaining({ code: 'routines.invalidRepeat', path: [2] }),
    ]);
  });

  it('accepts a label of 40 characters and rejects 41 with routines.labelTooLong', () => {
    const fixture = anEditFixture();

    expect(isOkLabel(fixture, '💪'.repeat(40))).toBe(true);
    expect(
      unwrapErr(updateBlock(fixture, blockIdOf('circuit'), { label: 'a'.repeat(41) })),
    ).toMatchObject({ code: 'routines.labelTooLong', details: { maximum: 40 } });
  });

  it('fails with routines.nodeNotFound for a non-block id', () => {
    expect(unwrapErr(updateBlock(anEditFixture(), blockIdOf('rest'), { repeat: 2 })).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

function isOkLabel(routine: Routine, label: string): boolean {
  return updateBlock(routine, blockIdOf('circuit'), { label }).ok;
}

describe('updateRest', () => {
  it('changes the duration of a rest', () => {
    const edited = unwrap(updateRest(anEditFixture(), restStepIdOf('rest'), durationConstant(15)));

    expect(toSeconds(restById(edited, 'rest').duration)).toBe(15);
  });

  it('fails with routines.nodeNotFound when the id is not a rest', () => {
    expect(
      unwrapErr(updateRest(anEditFixture(), restStepIdOf('pushups'), durationConstant(1))).code,
    ).toBe('routines.nodeNotFound');
  });
});

describe('changeExercise', () => {
  it('refers to another exercise and keeps the mode and sets', () => {
    const original = anEditFixture();

    const edited = unwrap(
      changeExercise(original, exerciseStepIdOf('squats'), exerciseIdOf('dip')),
    );

    expect(stepById(edited, 'squats').exerciseId).toBe('dip');
    expect(stepById(edited, 'squats').mode).toBe('reps');
    expect(stepById(edited, 'squats').sets).toBe(stepById(original, 'squats').sets);
  });

  it('fails with routines.nodeNotFound for an unknown step', () => {
    expect(
      unwrapErr(changeExercise(anEditFixture(), exerciseStepIdOf('rest'), exerciseIdOf('dip')))
        .code,
    ).toBe('routines.nodeNotFound');
  });
});

describe('setExerciseMode', () => {
  it('switches to timed, filling every set without a duration with the default work duration', () => {
    const edited = unwrap(setExerciseMode(anEditFixture(), exerciseStepIdOf('squats'), 'timed'));
    const step = stepById(edited, 'squats');

    expect(step.mode).toBe('timed');
    expect(step.sets.map(({ target }) => target)).toEqual([
      { reps: 12, duration: DEFAULT_WORK_DURATION },
      { reps: 10, duration: DEFAULT_WORK_DURATION },
    ]);
  });

  it('keeps an existing duration when switching to timed', () => {
    const reps = unwrap(setExerciseMode(anEditFixture(), exerciseStepIdOf('pushups'), 'reps'));

    const timed = unwrap(setExerciseMode(reps, exerciseStepIdOf('pushups'), 'timed'));

    expect(
      toSeconds(stepById(timed, 'pushups').sets[0]?.target.duration ?? DEFAULT_WORK_DURATION),
    ).toBe(40);
  });

  it('never deletes a target when switching to reps', () => {
    const original = anEditFixture();

    const edited = unwrap(setExerciseMode(original, exerciseStepIdOf('pushups'), 'reps'));

    expect(stepById(edited, 'pushups').mode).toBe('reps');
    expect(stepById(edited, 'pushups').sets).toEqual(stepById(original, 'pushups').sets);
  });

  it('never fills in a work duration when switching to reps', () => {
    const timedWithoutDuration = aRoutine()
      .with(anExerciseStep().withId('plank').timed().withSets(aSet().reps(5)))
      .build();

    const edited = unwrap(setExerciseMode(timedWithoutDuration, exerciseStepIdOf('plank'), 'reps'));

    expect(stepById(edited, 'plank').sets.map(({ target }) => target)).toEqual([{ reps: 5 }]);
  });

  it('returns the same routine when the mode does not change', () => {
    const original = anEditFixture();

    expect(unwrap(setExerciseMode(original, exerciseStepIdOf('squats'), 'reps'))).toBe(original);
  });

  it('fails with routines.nodeNotFound for an unknown step', () => {
    expect(unwrapErr(setExerciseMode(anEditFixture(), exerciseStepIdOf('x'), 'reps')).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('addSet', () => {
  it('appends a copy of the last set (targets and rest after)', () => {
    const edited = unwrap(addSet(anEditFixture(), exerciseStepIdOf('squats')));
    const sets = stepById(edited, 'squats').sets;

    expect(sets).toHaveLength(3);
    expect(sets[2]).toEqual(sets[1]);
  });

  it('appends the default set of the mode when the step has no sets', () => {
    const noSets = aRoutine().with(anExerciseStep().withId('empty').timed().withNoSets()).build();

    const edited = unwrap(addSet(noSets, exerciseStepIdOf('empty')));

    expect(stepById(edited, 'empty').sets).toEqual([
      { target: { duration: DEFAULT_WORK_DURATION }, restAfter: durationConstant(0) },
    ]);
  });

  it('fails with routines.nodeNotFound for an unknown step', () => {
    expect(unwrapErr(addSet(anEditFixture(), exerciseStepIdOf('x'))).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('removeSet', () => {
  it('removes the set at the index', () => {
    const edited = unwrap(removeSet(anEditFixture(), exerciseStepIdOf('squats'), 0));

    expect(stepById(edited, 'squats').sets.map(({ target }) => target.reps)).toEqual([10]);
  });

  it('refuses to remove the only set with routines.cannotRemoveLastSet', () => {
    expect(unwrapErr(removeSet(anEditFixture(), exerciseStepIdOf('pushups'), 0))).toMatchObject({
      code: 'routines.cannotRemoveLastSet',
      details: { stepId: 'pushups' },
    });
  });

  it.each([-1, 2, 0.5])('fails with routines.setNotFound for index %p', (index) => {
    expect(unwrapErr(removeSet(anEditFixture(), exerciseStepIdOf('squats'), index))).toMatchObject({
      code: 'routines.setNotFound',
      details: { stepId: 'squats', setIndex: index },
    });
  });

  it('fails with routines.nodeNotFound for an unknown step', () => {
    expect(unwrapErr(removeSet(anEditFixture(), exerciseStepIdOf('x'), 0)).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('updateSet', () => {
  it('replaces the whole target of one set', () => {
    const edited = unwrap(
      updateSet(anEditFixture(), exerciseStepIdOf('squats'), 1, {
        target: { reps: 8, weight: kg(60) },
      }),
    );
    const sets = stepById(edited, 'squats').sets;

    expect(sets[1]?.target).toEqual({ reps: 8, weight: kg(60) });
    expect(toSeconds(sets[1]?.restAfter ?? durationConstant(0))).toBe(60);
    expect(sets[0]?.target).toEqual({ reps: 12 });
  });

  it('changes the rest after a set and keeps its target', () => {
    const edited = unwrap(
      updateSet(anEditFixture(), exerciseStepIdOf('squats'), 0, {
        restAfter: durationConstant(90),
      }),
    );
    const set = stepById(edited, 'squats').sets[0];

    expect(set?.target).toEqual({ reps: 12 });
    expect(toSeconds(set?.restAfter ?? durationConstant(0))).toBe(90);
  });

  it('fails with routines.setNotFound for a missing set', () => {
    expect(unwrapErr(updateSet(anEditFixture(), exerciseStepIdOf('squats'), 5, {})).code).toBe(
      'routines.setNotFound',
    );
  });

  it('fails with routines.nodeNotFound for an unknown step', () => {
    expect(unwrapErr(updateSet(anEditFixture(), exerciseStepIdOf('x'), 0, {})).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('updateRoutineDetails', () => {
  it('changes the name and notes as typed (checked on save) and keeps the tree', () => {
    const original = anEditFixture();

    const edited = updateRoutineDetails(original, { name: ' Demo  ', notes: 'Easy' });

    expect(edited).toMatchObject({ name: ' Demo  ', notes: 'Easy' });
    expect(edited.root).toBe(original.root);
    expect(Object.isFrozen(edited)).toBe(true);
  });

  it('changes only the given field', () => {
    expect(updateRoutineDetails(anEditFixture(), { notes: 'n' })).toMatchObject({
      name: 'Fixture',
      notes: 'n',
    });
    expect(updateRoutineDetails(anEditFixture(), { name: 'x' }).notes).toBe('');
  });
});
