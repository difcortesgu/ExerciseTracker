import type { RoutineNodeId } from '../domain/routine';
import type { MoveTarget } from '../domain/routine-edits';
import type { LocatedNode } from '../domain/routine-iterator';

import type { EditorRow, NodeRow } from './editor-rows';

/** What a drop asks the domain's one reorder rule (`moveNode`) to do. */
export interface ResolvedDrop {
  readonly nodeId: RoutineNodeId;
  readonly target: MoveTarget;
}

/** A node's index among its siblings once `dragged` is taken out (the domain's convention). */
const indexAfterRemoval = (located: LocatedNode, dragged: LocatedNode): number =>
  located.parentId === dragged.parentId && dragged.index < located.index
    ? located.index - 1
    : located.index;

const childCountAfterRemoval = (block: EditorRow & { kind: 'end' }, dragged: LocatedNode): number =>
  block.block.node.children.length - (dragged.parentId === block.block.node.id ? 1 : 0);

/** Where a node lands when `above` is the row right above it (ADR-005 §10). */
function targetBelow(above: EditorRow | undefined, dragged: LocatedNode, root: MoveTarget) {
  if (above === undefined) return root;
  if (above.kind === 'end') {
    const { block } = above;
    return block.parentId === null
      ? { parentId: block.node.id, index: childCountAfterRemoval(above, dragged) }
      : { parentId: block.parentId, index: indexAfterRemoval(block, dragged) + 1 };
  }
  const { located } = above;
  if (located.node.kind === 'block' && !above.collapsed) {
    return { parentId: located.node.id, index: 0 };
  }
  return located.parentId === null
    ? root
    : { parentId: located.parentId, index: indexAfterRemoval(located, dragged) + 1 };
}

const isNodeRow = (row: EditorRow | undefined): row is NodeRow => row?.kind === 'node';

/**
 * Translates a drop in the editor's row list (row `from` released at position `to`, as reported by
 * the reorderable list) into `(node, parent block, index after removal)` for the domain `moveNode`
 * (S2-19, ADR-005 §10). Pure: no reorder rule here, only "which row is right above the drop". The
 * row above decides: none → first at the top level; an expanded block → first in it; a block's end
 * row → right after that block; any other node → right after it, in its parent. `null` when
 * nothing moves (same place, an end row, an index outside the rows).
 */
export function resolveDrop(
  rows: readonly EditorRow[],
  from: number,
  to: number,
): ResolvedDrop | null {
  const draggedRow = rows[from];
  const rootEnd = rows.at(-1);
  if (from === to || !isNodeRow(draggedRow) || rootEnd?.kind !== 'end') return null;
  const dragged = draggedRow.located;
  const remaining = rows.filter((_row, index) => index !== from);
  const root: MoveTarget = { parentId: rootEnd.block.node.id, index: 0 };
  return Object.freeze({
    nodeId: dragged.node.id,
    target: Object.freeze(targetBelow(remaining[to - 1], dragged, root)),
  });
}
