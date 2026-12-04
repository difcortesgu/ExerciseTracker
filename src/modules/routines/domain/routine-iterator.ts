import type { ExerciseId } from '@shared/domain/ids';

import type { BlockId, ExerciseStep, Routine, RoutineNode, RoutineNodeId } from './routine';
import type { NodePath } from './validate-routine';

/**
 * One node of a routine with its position in the tree (Iterator over the Composite, ADR-005 §12).
 * `locateNodes` is the **one** generic traversal: validation, the tree edits, the "Move to…"
 * destinations, readiness, list counts and the editor rows (presentation) all consume it.
 */
export interface LocatedNode {
  readonly node: RoutineNode;
  /** Child indexes from the root; `[]` is the root. */
  readonly path: NodePath;
  /** The enclosing block; `null` for the root. */
  readonly parentId: BlockId | null;
  /** Position among the parent's children (0 for the root). */
  readonly index: number;
  /** Number of children of the parent (1 for the root), so "first" / "last" need no second walk. */
  readonly siblingCount: number;
  /** 0 for the root, 1 for its children (the editor's top level), … */
  readonly depth: number;
}

function locateSubtree(located: LocatedNode, into: LocatedNode[]): void {
  into.push(Object.freeze(located));
  const { node, path, depth } = located;
  if (node.kind !== 'block') return;
  node.children.forEach((child, index) =>
    locateSubtree(
      {
        node: child,
        path: Object.freeze([...path, index]),
        parentId: node.id,
        index,
        siblingCount: node.children.length,
        depth: depth + 1,
      },
      into,
    ),
  );
}

/** Every node of the routine, depth-first, parents before children, the root first. */
export function locateNodes(routine: Routine): readonly LocatedNode[] {
  const located: LocatedNode[] = [];
  locateSubtree(
    {
      node: routine.root,
      path: Object.freeze([]),
      parentId: null,
      index: 0,
      siblingCount: 1,
      depth: 0,
    },
    located,
  );
  return Object.freeze(located);
}

/** The node with this id and its position, or `null` when the routine has no such node. */
export function locateNode(routine: Routine, id: RoutineNodeId): LocatedNode | null {
  return locateNodes(routine).find(({ node }) => node.id === id) ?? null;
}

const exerciseStepsOf = (routine: Routine): readonly ExerciseStep[] =>
  locateNodes(routine)
    .map(({ node }) => node)
    .filter((node): node is ExerciseStep => node.kind === 'exercise');

/** Every exercise the routine refers to, once each, in tree order. */
export function exerciseIdsOf(routine: Routine): ReadonlySet<ExerciseId> {
  return new Set(exerciseStepsOf(routine).map(({ exerciseId }) => exerciseId));
}

/** Number of exercise steps in the tree, not multiplied by rounds (routine list items, S2-11). */
export function countExerciseSteps(routine: Routine): number {
  return exerciseStepsOf(routine).length;
}
