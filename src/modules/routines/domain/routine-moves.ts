import { andThen, err, ok, type Result } from '@shared/domain/result';

import type { BlockId, Routine, RoutineNodeId } from './routine';
import type { MoveDestination, MoveTarget, RoutineEditError } from './routine-edits';
import { locateNode, locateNodes } from './routine-iterator';
import {
  editBlock,
  editError,
  locateOfKind,
  nodeNotFound,
  withChildInserted,
  withoutChild,
} from './tree-rewrite';
import type { NodePath } from './validate-routine';

/**
 * Reordering (S2-05, decision Q4): `moveNode` is **the one reorder rule**. Move up / Move down /
 * "Move to…" and the drag-and-drop drop handler (presentation `resolveDrop`) all end up here, so
 * buttons and gestures can never disagree. Exported through `routine-edits.ts`.
 */

type EditResult = Result<Routine, RoutineEditError>;

/**
 * Whether `path` is `ancestor` itself or lies below it. An `ancestor` deeper than `path` fails on
 * its first index past the end of `path` (`undefined` never equals an index).
 */
const isWithin = (path: NodePath, ancestor: NodePath): boolean =>
  ancestor.every((index, depth) => path[depth] === index);

const isValidIndex = (index: number): boolean => Number.isInteger(index) && index >= 0;

/**
 * Takes the node (with its subtree) out of its parent and inserts it at `target.index` of
 * `target.parentId`, the index counted after the removal (past the end = last). The root, a target
 * inside the node itself, or an index that is not a whole number ≥ 0 → `routines.invalidMove`.
 * Landing where it already is returns the same routine object (no change for the editor).
 */
export function moveNode(routine: Routine, nodeId: RoutineNodeId, target: MoveTarget): EditResult {
  const { parentId, index } = target;
  const located = locateNode(routine, nodeId);
  if (located === null) return nodeNotFound(nodeId);
  const destination = locateOfKind(routine, parentId, 'block');
  if (destination === null) return nodeNotFound(parentId);
  const from = located.parentId;
  if (from === null || !isValidIndex(index) || isWithin(destination.path, located.path)) {
    return err(editError('routines.invalidMove', { nodeId, parentId, index }));
  }
  const landing = Math.min(index, located.siblingCount - 1);
  if (from === parentId && landing === located.index) return ok(routine);
  const removed = editBlock(routine, from, (parent) => withoutChild(parent, located.index));
  return andThen(removed, (withoutNode) =>
    editBlock(withoutNode, parentId, (parent) => withChildInserted(parent, index, located.node)),
  );
}

/** Swaps with the previous sibling; the first child (and the root) returns the same routine. */
export function moveNodeUp(routine: Routine, nodeId: RoutineNodeId): EditResult {
  const located = locateNode(routine, nodeId);
  if (located === null) return nodeNotFound(nodeId);
  const { parentId, index } = located;
  if (parentId === null || index === 0) return ok(routine);
  return moveNode(routine, nodeId, { parentId, index: index - 1 });
}

/**
 * Swaps with the next sibling; the last child (and the root) returns the same routine: for the last
 * child `index + 1` is past the end, which `moveNode` lands where the node already is.
 */
export function moveNodeDown(routine: Routine, nodeId: RoutineNodeId): EditResult {
  const located = locateNode(routine, nodeId);
  if (located === null) return nodeNotFound(nodeId);
  const { parentId, index } = located;
  if (parentId === null) return ok(routine);
  return moveNode(routine, nodeId, { parentId, index: index + 1 });
}

/** "Move to…": the node becomes the last child of `parentId`. */
export function moveNodeInto(
  routine: Routine,
  nodeId: RoutineNodeId,
  parentId: BlockId,
): EditResult {
  const destination = locateOfKind(routine, parentId, 'block');
  if (destination === null) return nodeNotFound(parentId);
  return moveNode(routine, nodeId, { parentId, index: destination.node.children.length });
}

/**
 * The destinations of "Move to…" (S2-19): every block, the root first, then depth-first, except the
 * node itself and its descendants (the drop targets of drag-and-drop exclude the same blocks).
 * Nothing for an unknown node.
 */
export function listMoveDestinations(
  routine: Routine,
  nodeId: RoutineNodeId,
): readonly MoveDestination[] {
  const moved = locateNode(routine, nodeId);
  if (moved === null) return Object.freeze([]);
  const destinations: MoveDestination[] = [];
  // Depth-first order: the labels of a block's ancestors are the latest blocks seen at each depth.
  let labels: readonly string[] = [];
  for (const { node, path, depth } of locateNodes(routine)) {
    if (node.kind !== 'block') continue;
    labels = depth === 0 ? [] : Object.freeze([...labels.slice(0, depth - 1), node.label]);
    if (!isWithin(path, moved.path)) {
      destinations.push(Object.freeze({ blockId: node.id, path, isTopLevel: depth === 0, labels }));
    }
  }
  return Object.freeze(destinations);
}
