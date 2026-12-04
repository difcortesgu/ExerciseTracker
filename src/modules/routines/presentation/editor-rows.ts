import type { Block, BlockId, Routine, RoutineNodeId } from '../domain/routine';
import { locateNodes, type LocatedNode } from '../domain/routine-iterator';
import type { NodePath } from '../domain/validate-routine';

/** A located block (its `node` is a `Block`). */
export type LocatedBlock = LocatedNode & { readonly node: Block };

/** One visible node, indented by `located.depth`. */
export interface NodeRow {
  readonly kind: 'node';
  readonly key: string;
  readonly located: LocatedNode;
  /** A block whose children are hidden (editor-only state, A11); always `false` for leaves. */
  readonly collapsed: boolean;
}

/** The end of an expanded block: holds its **Add** action and is a drop position (ADR-005 §10). */
export interface BlockEndRow {
  readonly kind: 'end';
  readonly key: string;
  readonly block: LocatedBlock;
  /** Indentation of the block's children. */
  readonly depth: number;
  /** The root's end row: "Add to top level". */
  readonly isTopLevel: boolean;
}

export type EditorRow = NodeRow | BlockEndRow;

const isLocatedBlock = (located: LocatedNode): located is LocatedBlock =>
  located.node.kind === 'block';

const endRowOf = (block: LocatedBlock): BlockEndRow =>
  Object.freeze({
    kind: 'end',
    key: `end:${block.node.id}`,
    block,
    depth: block.depth + 1,
    isTopLevel: block.parentId === null,
  });

/**
 * The editor's single list of rows (S2-18, ADR-005 §10), from the domain's one traversal
 * (`locateNodes`): one row per visible node (the root is not shown, A2) and one end row after each
 * expanded block's children. Collapsed blocks are one row; nothing below them is shown.
 */
export function buildEditorRows(
  routine: Routine,
  collapsed: ReadonlySet<BlockId>,
): readonly EditorRow[] {
  const rows: EditorRow[] = [];
  const openBlocks: LocatedBlock[] = [];
  /** Ids of nodes not shown or whose children are not shown. */
  const hidden = new Set<string>();
  const closeBlocksFrom = (depth: number) => {
    while ((openBlocks.at(-1)?.depth ?? -1) >= depth) {
      const block = openBlocks.pop();
      if (block !== undefined) rows.push(endRowOf(block));
    }
  };

  for (const located of locateNodes(routine)) {
    const parentHidden = located.parentId !== null && hidden.has(located.parentId);
    const isCollapsed = located.node.kind === 'block' && collapsed.has(located.node.id);
    if (parentHidden || isCollapsed) hidden.add(located.node.id);
    if (parentHidden) continue;
    closeBlocksFrom(located.depth);
    if (located.depth > 0) {
      rows.push(
        Object.freeze({ kind: 'node', key: located.node.id, located, collapsed: isCollapsed }),
      );
    }
    if (isLocatedBlock(located) && !isCollapsed) openBlocks.push(located);
  }
  closeBlocksFrom(0);
  return Object.freeze(rows);
}

/** The node a problem's path points to, and the blocks to expand to show it (S2-17). */
export interface PathTarget {
  readonly nodeId: RoutineNodeId;
  /** Enclosing blocks below the root, outermost first. */
  readonly ancestorIds: readonly BlockId[];
}

const samePath = (first: NodePath, second: NodePath): boolean =>
  first.length === second.length && first.every((index, depth) => second[depth] === index);

const isPrefixOf = (prefix: NodePath, path: NodePath): boolean =>
  prefix.length < path.length && prefix.every((index, depth) => path[depth] === index);

/** `null` for the routine itself (`[]`) or a path that no longer exists. */
export function nodeAtPath(routine: Routine, path: NodePath): PathTarget | null {
  if (path.length === 0) return null;
  const located = locateNodes(routine);
  const target = located.find((candidate) => samePath(candidate.path, path));
  if (target === undefined) return null;
  const ancestorIds = located
    .filter((candidate) => candidate.depth > 0 && isPrefixOf(candidate.path, path))
    .flatMap((candidate) => (candidate.node.kind === 'block' ? [candidate.node.id] : []));
  return Object.freeze({ nodeId: target.node.id, ancestorIds: Object.freeze(ancestorIds) });
}
