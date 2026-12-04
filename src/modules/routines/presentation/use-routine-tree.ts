import { useCallback, useMemo, useRef, useState } from 'react';

import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import { ok, type Result } from '@shared/domain/result';

import type {
  BlockId,
  ExerciseMode,
  ExerciseStepId,
  RestStepId,
  Routine,
  RoutineNode,
  RoutineNodeId,
} from '../domain/routine';
import {
  addNode,
  addSet,
  changeExercise,
  listMoveDestinations,
  moveNode,
  moveNodeDown,
  moveNodeInto,
  moveNodeUp,
  removeNode,
  removeSet,
  setExerciseMode,
  updateBlock,
  updateRest,
  updateRoutineDetails,
  updateSet,
  type BlockChanges,
  type MoveDestination,
  type RoutineEditError,
  type SetChanges,
} from '../domain/routine-edits';
import type { RoutineNodeFactory } from '../domain/routine-node-factory';
import type { NodePath } from '../domain/validate-routine';

import { buildEditorRows, nodeAtPath, type EditorRow } from './editor-rows';
import { resolveDrop } from './resolve-drop';

type RoutineEdit = (routine: Routine) => Result<Routine, RoutineEditError>;

interface TreeState {
  readonly routine: Routine;
  /** The routine as last saved (or as opened); unsaved changes = `routine !== lastSaved`. */
  readonly lastSaved: Routine;
  /** Editor-only collapse state (A11); new blocks are expanded. */
  readonly collapsed: ReadonlySet<BlockId>;
  /**
   * The node to keep in view and in screen-reader focus (after a move or a jump to a problem); a
   * new object per request, so moving the same node twice scrolls to it twice.
   */
  readonly focus: FocusRequest | null;
}

/** A request to bring a node into view and focus. */
export interface FocusRequest {
  readonly nodeId: RoutineNodeId;
}

export interface RoutineTree {
  readonly routine: Routine;
  readonly rows: readonly EditorRow[];
  readonly isDirty: boolean;
  readonly focus: FocusRequest | null;
  readonly focusedNodeId: RoutineNodeId | null;
  readonly setName: (name: string) => void;
  readonly setNotes: (notes: string) => void;
  readonly addBlock: (parentId: BlockId) => void;
  readonly addRest: (parentId: BlockId) => void;
  /** Adds a node built elsewhere (an exercise step, a template's block) as the last child. */
  readonly insertNode: (parentId: BlockId, node: RoutineNode) => void;
  readonly updateBlock: (blockId: BlockId, changes: BlockChanges) => void;
  readonly updateRest: (restId: RestStepId, duration: Duration) => void;
  readonly setMode: (stepId: ExerciseStepId, mode: ExerciseMode) => void;
  readonly addSet: (stepId: ExerciseStepId) => void;
  readonly removeSet: (stepId: ExerciseStepId, setIndex: number) => void;
  readonly updateSet: (stepId: ExerciseStepId, setIndex: number, changes: SetChanges) => void;
  readonly changeExercise: (stepId: ExerciseStepId, exerciseId: ExerciseId) => void;
  readonly remove: (nodeId: RoutineNodeId) => void;
  readonly moveUp: (nodeId: RoutineNodeId) => void;
  readonly moveDown: (nodeId: RoutineNodeId) => void;
  readonly moveInto: (nodeId: RoutineNodeId, parentId: BlockId) => void;
  readonly moveDestinations: (nodeId: RoutineNodeId) => readonly MoveDestination[];
  /** A drop of row `from` at position `to`; `false` when the domain rejects it (snap back). */
  readonly drop: (from: number, to: number) => boolean;
  readonly isCollapsed: (blockId: BlockId) => boolean;
  readonly toggleCollapsed: (blockId: BlockId) => void;
  readonly collapse: (blockId: BlockId) => void;
  readonly expand: (blockId: BlockId) => void;
  /** Expands the blocks around the node at `path` and focuses it (tap on a problem). */
  readonly showPath: (path: NodePath) => void;
  /** After a save: the stored routine becomes the saved state (and replaces what was submitted). */
  readonly markSaved: (submitted: Routine, stored: Routine) => void;
}

const withCollapsed = (collapsed: ReadonlySet<BlockId>, blockId: BlockId, on: boolean) => {
  const next = new Set(collapsed);
  if (on) next.add(blockId);
  else next.delete(blockId);
  return next;
};

/**
 * The editor's in-memory routine (ADR-005 §6, MVVM): every edit is **one** pure domain call (S2-05)
 * whose result replaces the routine; an `err` leaves it unchanged. No tree rule lives here.
 */
export function useRoutineTree(initial: Routine, factory: RoutineNodeFactory): RoutineTree {
  const [state, setStateValue] = useState<TreeState>(() => ({
    routine: initial,
    lastSaved: initial,
    collapsed: new Set(),
    focus: null,
  }));
  // The latest state, so an edit's outcome is known synchronously (a drop must answer at once
  // whether it was accepted) and edits made in one tick build on each other.
  const latest = useRef(state);
  const setState = useCallback((update: (current: TreeState) => TreeState) => {
    latest.current = update(latest.current);
    setStateValue(latest.current);
  }, []);
  const { routine, collapsed } = state;
  const rows = useMemo(() => buildEditorRows(routine, collapsed), [routine, collapsed]);

  /** Applies one domain edit to the current routine; `focus` keeps a moved node in view. */
  const apply = useCallback(
    (edit: RoutineEdit, focus?: RoutineNodeId): boolean => {
      const result = edit(latest.current.routine);
      if (result.ok) {
        setState((current) => ({
          ...current,
          routine: result.value,
          focus: focus === undefined ? current.focus : { nodeId: focus },
        }));
      }
      return result.ok;
    },
    [setState],
  );

  const setCollapsed = useCallback(
    (blockId: BlockId, on: boolean) =>
      setState((current) => ({
        ...current,
        collapsed: withCollapsed(current.collapsed, blockId, on),
      })),
    [setState],
  );

  return {
    routine,
    rows,
    isDirty: routine !== state.lastSaved,
    focus: state.focus,
    focusedNodeId: state.focus?.nodeId ?? null,
    setName: (name) => apply((current) => ok(updateRoutineDetails(current, { name }))),
    setNotes: (notes) => apply((current) => ok(updateRoutineDetails(current, { notes }))),
    addBlock: (parentId) => apply((current) => addNode(current, parentId, factory.block())),
    addRest: (parentId) => apply((current) => addNode(current, parentId, factory.rest())),
    insertNode: (parentId, node) => apply((current) => addNode(current, parentId, node), node.id),
    updateBlock: (blockId, changes) => apply((current) => updateBlock(current, blockId, changes)),
    updateRest: (restId, duration) => apply((current) => updateRest(current, restId, duration)),
    setMode: (stepId, mode) => apply((current) => setExerciseMode(current, stepId, mode)),
    addSet: (stepId) => apply((current) => addSet(current, stepId)),
    removeSet: (stepId, setIndex) => apply((current) => removeSet(current, stepId, setIndex)),
    updateSet: (stepId, setIndex, changes) =>
      apply((current) => updateSet(current, stepId, setIndex, changes)),
    changeExercise: (stepId, exerciseId) =>
      apply((current) => changeExercise(current, stepId, exerciseId)),
    remove: (nodeId) => apply((current) => removeNode(current, nodeId)),
    moveUp: (nodeId) => apply((current) => moveNodeUp(current, nodeId), nodeId),
    moveDown: (nodeId) => apply((current) => moveNodeDown(current, nodeId), nodeId),
    moveInto: (nodeId, parentId) =>
      apply((current) => moveNodeInto(current, nodeId, parentId), nodeId),
    moveDestinations: (nodeId) => listMoveDestinations(routine, nodeId),
    drop: (from, to) => {
      const resolved = resolveDrop(rows, from, to);
      return (
        resolved !== null &&
        apply((current) => moveNode(current, resolved.nodeId, resolved.target), resolved.nodeId)
      );
    },
    isCollapsed: (blockId) => collapsed.has(blockId),
    toggleCollapsed: (blockId) => setCollapsed(blockId, !collapsed.has(blockId)),
    collapse: (blockId) => setCollapsed(blockId, true),
    expand: (blockId) => setCollapsed(blockId, false),
    showPath: (path) => {
      const target = nodeAtPath(routine, path);
      if (target === null) return;
      setState((current) => {
        const next = new Set(current.collapsed);
        target.ancestorIds.forEach((id) => next.delete(id));
        return { ...current, collapsed: next, focus: { nodeId: target.nodeId } };
      });
    },
    markSaved: (submitted, stored) =>
      setState((current) => ({
        ...current,
        lastSaved: stored,
        routine: current.routine === submitted ? stored : current.routine,
      })),
  };
}
