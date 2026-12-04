import * as fc from 'fast-check';

import { aBlock, anExerciseStep, aRestStep, aRoutine } from '@test/builders/routine.builder';
import { aValidRoutine } from '@test/builders/routine.arbitrary';

import {
  countExerciseSteps,
  exerciseIdsOf,
  locateNode,
  locateNodes,
  type LocatedNode,
} from './routine-iterator';
import { unwrap } from '@test/support/unwrap';

import { parseRestStepId, type RoutineNode } from './routine';
import type { NodePath } from './validate-routine';

const nodeAt = (root: RoutineNode, path: NodePath): RoutineNode | undefined =>
  path.reduce<RoutineNode | undefined>(
    (current, index) => (current?.kind === 'block' ? current.children[index] : undefined),
    root,
  );

const nestedRoutine = () =>
  aRoutine()
    .withRoot(
      aBlock()
        .withId('root')
        .with(
          anExerciseStep().withId('pushups').forExercise('pushup'),
          aBlock()
            .withId('circuit')
            .repeat(3)
            .with(
              aRestStep().withId('rest'),
              aBlock().withId('inner').with(anExerciseStep().withId('squats').forExercise('squat')),
            ),
          anExerciseStep().withId('pushups-again').forExercise('pushup'),
        ),
    )
    .build();

describe('locateNodes (Iterator over the Composite)', () => {
  it('starts with the root: no parent, empty path, index 0, one sibling, depth 0', () => {
    const [root] = locateNodes(nestedRoutine());

    expect(root).toMatchObject({
      path: [],
      parentId: null,
      index: 0,
      siblingCount: 1,
      depth: 0,
    });
    expect(root?.node.id).toBe('root');
  });

  it('visits every node depth-first, parents before their children', () => {
    expect(locateNodes(nestedRoutine()).map(({ node }) => node.id)).toEqual([
      'root',
      'pushups',
      'circuit',
      'rest',
      'inner',
      'squats',
      'pushups-again',
    ]);
  });

  it('gives each node its path, parent, index, sibling count and depth', () => {
    const byId = new Map<string, LocatedNode>(
      locateNodes(nestedRoutine()).map((located) => [located.node.id, located]),
    );

    expect(byId.get('circuit')).toMatchObject({
      path: [1],
      parentId: 'root',
      index: 1,
      siblingCount: 3,
      depth: 1,
    });
    expect(byId.get('squats')).toMatchObject({
      path: [1, 1, 0],
      parentId: 'inner',
      index: 0,
      siblingCount: 1,
      depth: 3,
    });
    expect(byId.get('pushups-again')).toMatchObject({ index: 2, siblingCount: 3, depth: 1 });
  });

  it('locates only the root of an empty routine', () => {
    const located = locateNodes(aRoutine().with().build());

    expect(located).toHaveLength(1);
  });

  it('returns a frozen list', () => {
    expect(Object.isFrozen(locateNodes(nestedRoutine()))).toBe(true);
  });

  it('finds the node at each located path (property)', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        locateNodes(routine).forEach(({ node, path }) => {
          expect(nodeAt(routine.root, path)).toBe(node);
        });
      }),
    );
  });
});

describe('locateNode', () => {
  it('finds a node by id with its position', () => {
    expect(locateNode(nestedRoutine(), unwrap(parseRestStepId('rest')))).toMatchObject({
      path: [1, 0],
      parentId: 'circuit',
      depth: 2,
    });
  });

  it('returns null for an unknown id', () => {
    expect(locateNode(nestedRoutine(), unwrap(parseRestStepId('missing')))).toBeNull();
  });
});

describe('exerciseIdsOf', () => {
  it('lists every referenced exercise once, at any depth', () => {
    expect([...exerciseIdsOf(nestedRoutine())]).toEqual(['pushup', 'squat']);
  });

  it('is empty for a routine without exercise steps', () => {
    expect(exerciseIdsOf(aRoutine().with(aRestStep()).build()).size).toBe(0);
  });
});

describe('countExerciseSteps', () => {
  it('counts exercise steps in the tree, not multiplied by rounds', () => {
    expect(countExerciseSteps(nestedRoutine())).toBe(3);
  });

  it('is 0 for an empty routine', () => {
    expect(countExerciseSteps(aRoutine().with().build())).toBe(0);
  });
});
