import * as fc from 'fast-check';

import { aValidRoutine } from '@test/builders/routine.arbitrary';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap } from '@test/support/unwrap';

import type { Block, Routine, RoutineNode } from './routine';
import {
  addNode,
  moveNode,
  moveNodeDown,
  moveNodeInto,
  moveNodeUp,
  removeNode,
  type RoutineEditError,
} from './routine-edits';
import { locateNodes, type LocatedNode } from './routine-iterator';
import { createRoutineNodeFactory } from './routine-node-factory';
import type { Result } from '@shared/domain/result';

const OPERATIONS = ['add', 'remove', 'move', 'up', 'down', 'into'] as const;
type Operation = (typeof OPERATIONS)[number];

interface Edit {
  readonly operation: Operation;
  readonly nodePick: number;
  readonly blockPick: number;
  readonly index: number;
}

const anyEdits = fc.array(
  fc.record({
    operation: fc.constantFrom(...OPERATIONS),
    nodePick: fc.nat(),
    blockPick: fc.nat(),
    index: fc.integer({ min: 0, max: 6 }),
  }),
  { maxLength: 12 },
);

const pick = <T>(items: readonly T[], at: number): T => {
  const item = items[at % items.length];
  if (item === undefined) throw new Error('nothing to pick from');
  return item;
};

const blocksOf = (routine: Routine): readonly (LocatedNode & { readonly node: Block })[] =>
  locateNodes(routine).flatMap((located) =>
    located.node.kind === 'block' ? [{ ...located, node: located.node }] : [],
  );

const subtreeSize = (node: RoutineNode): number =>
  node.kind === 'block' ? 1 + node.children.reduce((sum, child) => sum + subtreeSize(child), 0) : 1;

const idsOf = (routine: Routine): readonly string[] =>
  locateNodes(routine).map(({ node }) => node.id);

const leavesOf = (routine: Routine): ReadonlySet<RoutineNode> =>
  new Set(
    locateNodes(routine)
      .map(({ node }) => node)
      .filter((node) => node.kind !== 'block'),
  );

const sorted = (ids: readonly string[]): readonly string[] => [...ids].sort();

function newNode(
  factory: ReturnType<typeof createRoutineNodeFactory>,
  choice: number,
): RoutineNode {
  const nodes = [
    () => factory.rest(),
    () => factory.exerciseStep(exerciseIdOf('squat'), ['reps']),
    () => factory.block({ children: [factory.rest()] }),
  ];
  return pick(nodes, choice)();
}

function apply(routine: Routine, edit: Edit, factory: ReturnType<typeof createRoutineNodeFactory>) {
  const node = pick(locateNodes(routine), edit.nodePick).node;
  const block = pick(blocksOf(routine), edit.blockPick).node;
  const moves: Readonly<
    Record<Exclude<Operation, 'add' | 'remove'>, () => Result<Routine, RoutineEditError>>
  > = {
    move: () => moveNode(routine, node.id, { parentId: block.id, index: edit.index }),
    up: () => moveNodeUp(routine, node.id),
    down: () => moveNodeDown(routine, node.id),
    into: () => moveNodeInto(routine, node.id, block.id),
  };
  if (edit.operation === 'add') {
    const added = newNode(factory, edit.index);
    return { result: addNode(routine, block.id, added), sizeChange: subtreeSize(added) };
  }
  if (edit.operation === 'remove') {
    return { result: removeNode(routine, node.id), sizeChange: -subtreeSize(node) };
  }
  return { result: moves[edit.operation](), sizeChange: 0 };
}

describe('tree edit invariants (S2-05, property tests)', () => {
  it('keeps ids unique, changes the node count only by add/remove and never loses a moved node', () => {
    fc.assert(
      fc.property(aValidRoutine(), anyEdits, (start, edits) => {
        const factory = createRoutineNodeFactory(sequentialNodeIds('new'));
        edits.reduce((routine, edit) => {
          const { result, sizeChange } = apply(routine, edit, factory);
          const after = result.ok ? result.value : routine;
          const ids = idsOf(after);
          const isMove = result.ok && sizeChange === 0;

          expect(
            result.ok ||
              ['routines.invalidMove', 'routines.cannotRemoveRoot'].includes(result.error.code),
          ).toBe(true);
          expect(new Set(ids).size).toBe(ids.length);
          expect(ids).toHaveLength(idsOf(routine).length + (result.ok ? sizeChange : 0));
          expect(isMove ? sorted(ids) : null).toEqual(isMove ? sorted(idsOf(routine)) : null);
          expect(isMove ? leavesOf(after) : null).toEqual(isMove ? leavesOf(routine) : null);
          return after;
        }, start);
      }),
    );
  });

  it('restores an equal tree when a node is removed right after being added', () => {
    fc.assert(
      fc.property(aValidRoutine(), fc.nat(), fc.nat({ max: 2 }), (routine, blockPick, choice) => {
        const factory = createRoutineNodeFactory(sequentialNodeIds('new'));
        const added = newNode(factory, choice);
        const parent = pick(blocksOf(routine), blockPick).node;

        const restored = unwrap(removeNode(unwrap(addNode(routine, parent.id, added)), added.id));

        expect(restored).toEqual(routine);
      }),
    );
  });

  it('moves up exactly like moveNode to the same parent at index − 1', () => {
    fc.assert(
      fc.property(aValidRoutine(), fc.nat(), (routine, nodePick) => {
        const { node, parentId, index } = pick(locateNodes(routine), nodePick);
        const isFirst = parentId === null || index === 0;
        const expected = isFirst
          ? routine
          : unwrap(moveNode(routine, node.id, { parentId, index: index - 1 }));

        expect(unwrap(moveNodeUp(routine, node.id))).toEqual(expected);
      }),
    );
  });

  it('moves down exactly like moveNode to the same parent at index + 1', () => {
    fc.assert(
      fc.property(aValidRoutine(), fc.nat(), (routine, nodePick) => {
        const { node, parentId, index, siblingCount } = pick(locateNodes(routine), nodePick);
        const isLast = parentId === null || index === siblingCount - 1;
        const expected = isLast
          ? routine
          : unwrap(moveNode(routine, node.id, { parentId, index: index + 1 }));

        expect(unwrap(moveNodeDown(routine, node.id))).toEqual(expected);
      }),
    );
  });
});
