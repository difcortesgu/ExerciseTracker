import { domainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';

import type { Block, Routine, RoutineNode, RoutineNodeId } from './routine';
import type { RoutineEditError, RoutineEditErrorCode } from './routine-edits';
import { locateNode, type LocatedNode } from './routine-iterator';
import type { NodePath } from './validate-routine';

/**
 * Internal plumbing of the tree edits (S2-05): rebuilds only the branch from the root to the edited
 * node (structural sharing: every untouched subtree keeps its identity, so the UI re-renders only
 * what changed). Positions come from the one traversal, `locateNode`.
 */

const MESSAGES: Readonly<Record<RoutineEditErrorCode, string>> = {
  'routines.nodeNotFound': 'This part of the routine no longer exists.',
  'routines.cannotRemoveRoot': 'The routine itself cannot be removed.',
  'routines.invalidMove': 'This part of the routine cannot be moved there.',
  'routines.setNotFound': 'This set no longer exists.',
  'routines.cannotRemoveLastSet': 'An exercise needs at least one set.',
  'routines.labelTooLong': 'The block label is too long.',
};

export function editError(
  code: RoutineEditErrorCode,
  details: Readonly<Record<string, unknown>>,
): RoutineEditError {
  return domainError(code, MESSAGES[code], details);
}

export const nodeNotFound = (id: RoutineNodeId) => err(editError('routines.nodeNotFound', { id }));

/** A block with new children (frozen); everything else is kept. */
export function withChildren(block: Block, children: readonly RoutineNode[]): Block {
  return Object.freeze({ ...block, children: Object.freeze([...children]) });
}

/** A block without its child at `index`. */
export function withoutChild(block: Block, index: number): Block {
  return withChildren(
    block,
    block.children.filter((_child, childIndex) => childIndex !== index),
  );
}

/** A block with `node` inserted at `index` among its children (past the end = last). */
export function withChildInserted(block: Block, index: number, node: RoutineNode): Block {
  const children = [...block.children];
  children.splice(index, 0, node);
  return withChildren(block, children);
}

/** `block` with the node at `path` (relative to it, never empty) replaced by `replacement`. */
function replaceBelow(block: Block, path: NodePath, replacement: RoutineNode): Block {
  const [index, ...rest] = path;
  return withChildren(
    block,
    block.children.map((child, childIndex) => {
      if (childIndex !== index) return child;
      // A located path only ever leads through blocks (it comes from `locateNodes`).
      return rest.length === 0 || child.kind !== 'block'
        ? replacement
        : replaceBelow(child, rest, replacement);
    }),
  );
}

const withRoot = (routine: Routine, root: Block): Routine => Object.freeze({ ...routine, root });

/** The routine with the node at `path` replaced (never the root: `path` is not empty). */
export function withNodeAt(routine: Routine, path: NodePath, replacement: RoutineNode): Routine {
  return withRoot(routine, replaceBelow(routine.root, path, replacement));
}

/** The routine with the block at `path` replaced; `[]` replaces the root. */
function withBlockAt(routine: Routine, path: NodePath, block: Block): Routine {
  return path.length === 0 ? withRoot(routine, block) : withNodeAt(routine, path, block);
}

type NodeOfKind<K extends RoutineNode['kind']> = Extract<RoutineNode, { kind: K }>;

/** The located node when it exists and has the expected kind. */
export function locateOfKind<K extends RoutineNode['kind']>(
  routine: Routine,
  id: RoutineNodeId,
  kind: K,
): (LocatedNode & { readonly node: NodeOfKind<K> }) | null {
  const located = locateNode(routine, id);
  return located !== null && isOfKind(located.node, kind)
    ? { ...located, node: located.node }
    : null;
}

function isOfKind<K extends RoutineNode['kind']>(
  node: RoutineNode,
  kind: K,
): node is NodeOfKind<K> {
  return node.kind === kind;
}

/** Applies `edit` to the block with this id (the root included) and writes the result back. */
export function editBlock(
  routine: Routine,
  id: RoutineNodeId,
  edit: (block: Block) => Block,
): Result<Routine, RoutineEditError> {
  const located = locateOfKind(routine, id, 'block');
  if (located === null) return nodeNotFound(id);
  return ok(withBlockAt(routine, located.path, edit(located.node)));
}

/** Applies `edit` to the leaf (exercise step or rest) with this id and writes the result back. */
export function editLeaf<K extends 'exercise' | 'rest'>(
  routine: Routine,
  id: RoutineNodeId,
  kind: K,
  edit: (node: NodeOfKind<K>) => Result<NodeOfKind<K>, RoutineEditError>,
): Result<Routine, RoutineEditError> {
  const located = locateOfKind(routine, id, kind);
  if (located === null) return nodeNotFound(id);
  const edited = edit(located.node);
  if (!edited.ok) return edited;
  return ok(
    edited.value === located.node ? routine : withNodeAt(routine, located.path, edited.value),
  );
}
