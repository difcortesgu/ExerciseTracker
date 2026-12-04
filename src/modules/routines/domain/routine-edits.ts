import { characterCount } from '@shared/domain/display-text';
import type { DomainError } from '@shared/domain/domain-error';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

import type {
  BlockId,
  ExerciseMode,
  ExerciseSet,
  ExerciseStep,
  ExerciseStepId,
  RestStepId,
  Routine,
  RoutineNode,
  RoutineNodeId,
  SetTarget,
} from './routine';
import { ROUTINE_LIMITS } from './routine-details';
import { DEFAULT_WORK_DURATION, defaultExerciseSet } from './routine-node-factory';
import { locateNode } from './routine-iterator';
import {
  editBlock,
  editError,
  editLeaf,
  nodeNotFound,
  withChildInserted,
  withoutChild,
} from './tree-rewrite';
import type { NodePath } from './validate-routine';

/**
 * Immutable tree edits (S2-05): every change in the editor is one of these pure functions, each
 * returning a **new** routine (untouched subtrees keep their identity: structural sharing) or an
 * `err`. Edits never validate values (drafts may be invalid; `validateRoutine` reports them, DRY
 * with S0-22) except for structural rules that would break the tree itself (codes below).
 *
 * Phase 2 (core-dev, test-first), in this file — all `(routine: Routine, …) => Result<Routine,
 * RoutineEditError>` unless stated:
 * - `addNode(routine, parentId: BlockId, node: RoutineNode)` — appended as the last child;
 * - `removeNode(routine, nodeId: RoutineNodeId)` — with its subtree; root → `cannotRemoveRoot`;
 * - `updateBlock(routine, blockId: BlockId, changes: BlockChanges)` — label over
 *   `ROUTINE_LIMITS.blockLabelMaxLength` → `labelTooLong` (the only value rule here, like a name);
 * - `updateRest(routine, restId: RestStepId, duration: Duration)`;
 * - `changeExercise(routine, stepId: ExerciseStepId, exerciseId: ExerciseId)` — keeps mode and sets;
 * - `setExerciseMode(routine, stepId, mode: ExerciseMode)` — never deletes a target; switching to
 *   `timed` fills every set without a duration with `DEFAULT_WORK_DURATION` (S2-20);
 * - `addSet(routine, stepId)` — appends a copy of the last set (targets and rest after), or the
 *   factory's default set when the step has none (S2-04);
 * - `removeSet(routine, stepId, setIndex: number)` — the only set → `cannotRemoveLastSet`;
 *   no such index → `setNotFound`;
 * - `updateSet(routine, stepId, setIndex: number, changes: SetChanges)`;
 * - `updateRoutineDetails(routine, changes: { name?: string; notes?: string }): Routine` (no rule:
 *   name and notes are checked on save by `normaliseRoutineDetails`);
 * - `moveNode(routine, nodeId, target: MoveTarget)` — **the one reorder rule** (Q4): the node and
 *   its subtree are taken out, then inserted at `target.index` of `target.parentId`, counted after
 *   the removal; an index past the end means last. Target = the node or a descendant, an index
 *   below 0 or not a whole number → `invalidMove`;
 * - `moveNodeUp(routine, nodeId)` / `moveNodeDown(routine, nodeId)` — `moveNode` to (same parent,
 *   index ∓ 1); the first child up / last child down returns the **same** routine object;
 * - `moveNodeInto(routine, nodeId, parentId: BlockId)` — "Move to…": `moveNode` to the end;
 * - `listMoveDestinations(routine, nodeId): readonly MoveDestination[]` — every block (the root
 *   first, then depth-first) except the node itself and its descendants; the drop targets of
 *   drag-and-drop exclude the same blocks.
 * Unknown ids → `nodeNotFound` everywhere; on any `err` nothing changes.
 */
export type RoutineEditErrorCode =
  | 'routines.nodeNotFound'
  | 'routines.cannotRemoveRoot'
  | 'routines.invalidMove'
  | 'routines.setNotFound'
  | 'routines.cannotRemoveLastSet'
  | 'routines.labelTooLong';

export type RoutineEditError = DomainError<RoutineEditErrorCode>;

/** Changes to a block; absent fields stay as they are. */
export interface BlockChanges {
  readonly label?: string;
  readonly repeat?: number;
  readonly restBetweenRounds?: Duration;
}

/** Changes to one set; `target` replaces the whole target (omit a field there to clear it). */
export interface SetChanges {
  readonly target?: SetTarget;
  readonly restAfter?: Duration;
}

/** Where `moveNode` puts a node: a block and an index among its children after the removal. */
export interface MoveTarget {
  readonly parentId: BlockId;
  readonly index: number;
}

/** One entry of "Move to…" (S2-19), e.g. "Main circuit › Finisher". */
export interface MoveDestination {
  readonly blockId: BlockId;
  readonly path: NodePath;
  /** `true` for the root ("Top level" in the UI). */
  readonly isTopLevel: boolean;
  /** Labels from the top-level block down to this block (root excluded); `''` = unnamed block. */
  readonly labels: readonly string[];
}

// The one reorder rule and its button shortcuts (Q4) live next door; this file is the edits' API.
export {
  listMoveDestinations,
  moveNode,
  moveNodeDown,
  moveNodeInto,
  moveNodeUp,
} from './routine-moves';

type EditResult = Result<Routine, RoutineEditError>;

/** Appends `node` as the last child of the block `parentId` (the root id = the top level). */
export function addNode(routine: Routine, parentId: BlockId, node: RoutineNode): EditResult {
  return editBlock(routine, parentId, (parent) =>
    withChildInserted(parent, parent.children.length, node),
  );
}

/** Removes the node and its whole subtree; the root cannot be removed. */
export function removeNode(routine: Routine, nodeId: RoutineNodeId): EditResult {
  const located = locateNode(routine, nodeId);
  if (located === null) return nodeNotFound(nodeId);
  const { parentId, index } = located;
  if (parentId === null) return err(editError('routines.cannotRemoveRoot', { id: nodeId }));
  return editBlock(routine, parentId, (parent) => withoutChild(parent, index));
}

/** Changes a block's label, rounds or rest between rounds; only the label has a rule (A3). */
export function updateBlock(routine: Routine, blockId: BlockId, changes: BlockChanges): EditResult {
  const maximum = ROUTINE_LIMITS.blockLabelMaxLength;
  if (changes.label !== undefined && characterCount(changes.label) > maximum) {
    return err(editError('routines.labelTooLong', { maximum }));
  }
  return editBlock(routine, blockId, (block) =>
    Object.freeze({
      ...block,
      label: changes.label ?? block.label,
      repeat: changes.repeat ?? block.repeat,
      restBetweenRounds: changes.restBetweenRounds ?? block.restBetweenRounds,
    }),
  );
}

/** Changes the duration of a standalone rest. */
export function updateRest(routine: Routine, restId: RestStepId, duration: Duration): EditResult {
  return editLeaf(routine, restId, 'rest', (rest) => ok(Object.freeze({ ...rest, duration })));
}

const editStep = (
  routine: Routine,
  stepId: ExerciseStepId,
  edit: (step: ExerciseStep) => Result<ExerciseStep, RoutineEditError>,
): EditResult => editLeaf(routine, stepId, 'exercise', edit);

const withSets = (step: ExerciseStep, sets: readonly ExerciseSet[]): ExerciseStep =>
  Object.freeze({ ...step, sets: Object.freeze([...sets]) });

/** Refers the step to another exercise; mode, sets and targets are kept (S2-20). */
export function changeExercise(
  routine: Routine,
  stepId: ExerciseStepId,
  exerciseId: ExerciseId,
): EditResult {
  return editStep(routine, stepId, (step) => ok(Object.freeze({ ...step, exerciseId })));
}

const withWorkDuration = (set: ExerciseSet): ExerciseSet =>
  set.target.duration === undefined
    ? Object.freeze({
        ...set,
        target: Object.freeze({ ...set.target, duration: DEFAULT_WORK_DURATION }),
      })
    : set;

/** Switches timed ⇄ reps; never deletes a target; timed fills missing work durations (S2-20). */
export function setExerciseMode(
  routine: Routine,
  stepId: ExerciseStepId,
  mode: ExerciseMode,
): EditResult {
  return editStep(routine, stepId, (step) => {
    if (step.mode === mode) return ok(step);
    const sets = mode === 'timed' ? step.sets.map(withWorkDuration) : step.sets;
    return ok(Object.freeze({ ...withSets(step, sets), mode }));
  });
}

/** Appends a copy of the last set, or the mode's default set when there is none (S2-04). */
export function addSet(routine: Routine, stepId: ExerciseStepId): EditResult {
  return editStep(routine, stepId, (step) =>
    ok(withSets(step, [...step.sets, step.sets.at(-1) ?? defaultExerciseSet(step.mode)])),
  );
}

const hasSet = (step: ExerciseStep, setIndex: number): boolean =>
  Number.isInteger(setIndex) && setIndex >= 0 && setIndex < step.sets.length;

const setNotFound = (step: ExerciseStep, setIndex: number) =>
  err(editError('routines.setNotFound', { stepId: step.id, setIndex }));

/** Removes one set; the only set cannot be removed (S2-20). */
export function removeSet(routine: Routine, stepId: ExerciseStepId, setIndex: number): EditResult {
  return editStep(routine, stepId, (step) => {
    if (!hasSet(step, setIndex)) return setNotFound(step, setIndex);
    if (step.sets.length === 1) {
      return err(editError('routines.cannotRemoveLastSet', { stepId: step.id }));
    }
    return ok(
      withSets(
        step,
        step.sets.filter((_set, index) => index !== setIndex),
      ),
    );
  });
}

/** Replaces the target and/or the rest after one set. */
export function updateSet(
  routine: Routine,
  stepId: ExerciseStepId,
  setIndex: number,
  changes: SetChanges,
): EditResult {
  return editStep(routine, stepId, (step) => {
    if (!hasSet(step, setIndex)) return setNotFound(step, setIndex);
    const sets = step.sets.map((set, index) =>
      index === setIndex
        ? Object.freeze({
            target: changes.target ?? set.target,
            restAfter: changes.restAfter ?? set.restAfter,
          })
        : set,
    );
    return ok(withSets(step, sets));
  });
}

/** Name and notes as typed; checked on save by `normaliseRoutineDetails` (A3). */
export function updateRoutineDetails(
  routine: Routine,
  changes: { readonly name?: string; readonly notes?: string },
): Routine {
  return Object.freeze({
    ...routine,
    name: changes.name ?? routine.name,
    notes: changes.notes ?? routine.notes,
  });
}
