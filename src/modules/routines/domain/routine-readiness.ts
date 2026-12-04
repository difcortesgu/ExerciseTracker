import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { ExerciseId } from '@shared/domain/ids';

import type { Routine } from './routine';
import { locateNodes } from './routine-iterator';
import {
  validateRoutine,
  type NodePath,
  type RoutineValidationIssue,
  type ValidatedRoutine,
} from './validate-routine';

/**
 * Ready vs Draft (S2-13): a routine is **Ready** when it passes `validateRoutine` (S0-22) **and**
 * every exercise step refers to an exercise that exists (archived counts as existing, decision Q2).
 * Saving never requires Ready (PLAN §3).
 *
 * Phase 2 (core-dev, test-first), in this file:
 * `checkReadiness(routine: Routine, knownExerciseIds: ReadonlySet<ExerciseId>): RoutineReadiness`
 * — all validation issues plus one `routines.unknownExercise` per step whose exercise is not in
 * `knownExerciseIds`, each with the step's path; message "This exercise no longer exists. Choose
 * another one." (UI shows domain messages, never rewrites them).
 */
export interface UnknownExerciseIssue extends DomainError<'routines.unknownExercise'> {
  readonly path: NodePath;
}

/** Every problem the editor highlights; all carry the path of the node that caused them. */
export type RoutineIssue = RoutineValidationIssue | UnknownExerciseIssue;

export type RoutineReadiness =
  | { readonly status: 'ready'; readonly routine: ValidatedRoutine }
  | { readonly status: 'draft'; readonly issues: readonly RoutineIssue[] };

/** Shown for a step whose exercise does not exist (also by `CreateExerciseStep`). */
export const UNKNOWN_EXERCISE_MESSAGE = 'This exercise no longer exists. Choose another one.';

function unknownExerciseIssues(
  routine: Routine,
  knownExerciseIds: ReadonlySet<ExerciseId>,
): readonly UnknownExerciseIssue[] {
  return locateNodes(routine).flatMap(({ node, path }) =>
    node.kind === 'exercise' && !knownExerciseIds.has(node.exerciseId)
      ? [
          Object.freeze({
            ...domainError('routines.unknownExercise', UNKNOWN_EXERCISE_MESSAGE, {
              exerciseId: node.exerciseId,
            }),
            path,
          }),
        ]
      : [],
  );
}

/**
 * Ready vs Draft (S2-13): every `validateRoutine` issue, then one `routines.unknownExercise` per
 * step whose exercise is not in `knownExerciseIds` (the use cases resolve the ids once per request;
 * archived exercises are known, decision Q2). Pure.
 */
export function checkReadiness(
  routine: Routine,
  knownExerciseIds: ReadonlySet<ExerciseId>,
): RoutineReadiness {
  const validation = validateRoutine(routine);
  const unknown = unknownExerciseIssues(routine, knownExerciseIds);
  if (validation.ok && unknown.length === 0) {
    return Object.freeze({ status: 'ready', routine: validation.value });
  }
  const validationIssues = validation.ok ? [] : validation.error.issues;
  return Object.freeze({
    status: 'draft',
    issues: Object.freeze([...validationIssues, ...unknown]),
  });
}
