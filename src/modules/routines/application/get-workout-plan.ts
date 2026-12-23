import type { ExerciseReference, GetExerciseReferences } from '@modules/exercises';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { domainError } from '@shared/domain/domain-error';
import type { ExerciseId, RoutineId } from '@shared/domain/ids';
import { andThen, err, ok, type Result } from '@shared/domain/result';

import type { Routine } from '../domain/routine';
import type { RoutineIssue } from '../domain/routine-readiness';

import { createGetRoutine } from './get-routine';
import type { RoutineExercise, RoutineExercises, WorkoutPlan } from './routine-dtos';
import type { GetWorkoutPlanError, RoutineNotReadyError } from './routine-errors';
import type { RoutineReader } from './routine-repository';
import { inspectRoutine, resolveExercises } from './routine-inspection';
import { logged } from './routine-use-case-support';

/**
 * Use case (public, for `workout`): the plan of a saved Ready routine (S3-03, ADR-005 §1,
 * ADR-006 §T8) — the routine snapshot, its step list and its exercises. Reuses
 * `routine-inspection.ts` (`resolveExercises` + `inspectRoutine`) exactly as the preview does, so
 * preview and player cannot disagree. Unknown id → `routines.notFound` (logged at `info`); Draft →
 * `routines.notReady` with the issues; storage or exercise lookup failure → that `err`, logged.
 * Never rejects.
 */
export type GetWorkoutPlan = (
  routineId: RoutineId,
) => Promise<Result<WorkoutPlan, GetWorkoutPlanError>>;

export const GetWorkoutPlanToken = createToken<GetWorkoutPlan>('routines.GetWorkoutPlan');

export interface GetWorkoutPlanDependencies {
  readonly reader: RoutineReader;
  readonly getExerciseReferences: GetExerciseReferences;
  readonly logger: Logger;
}

type AvailableExercise = Extract<RoutineExercise, { status: 'available' }>;

const isAvailable = (exercise: RoutineExercise): exercise is AvailableExercise =>
  exercise.status === 'available';

/** The resolved exercises as references (archived ones included, D2). */
function referencesOf(exercises: RoutineExercises): ReadonlyMap<ExerciseId, ExerciseReference> {
  return new Map(
    [...exercises.values()]
      .filter(isAvailable)
      .map(({ id, name, isCustom, isArchived, trackedMetrics }) => [
        id,
        Object.freeze({ id, name, isCustom, isArchived, trackedMetrics }),
      ]),
  );
}

function routineNotReady(issues: readonly RoutineIssue[]): RoutineNotReadyError {
  return Object.freeze({
    ...domainError('routines.notReady', 'The routine is a draft and cannot be played.'),
    issues,
  });
}

/** Readiness, flatten and exercises through the preview's inspection path (DRY). */
function planOf(
  routine: Routine,
  exercises: RoutineExercises,
): Result<WorkoutPlan, RoutineNotReadyError> {
  const inspection = inspectRoutine(routine, exercises);
  if (inspection.status === 'draft') return err(routineNotReady(inspection.issues));
  return ok(
    Object.freeze({ routine, steps: inspection.steps, exercises: referencesOf(exercises) }),
  );
}

export function createGetWorkoutPlan(deps: GetWorkoutPlanDependencies): GetWorkoutPlan {
  const getRoutine = createGetRoutine({ reader: deps.reader, logger: deps.logger });
  return async (routineId) => {
    const routine = await getRoutine(routineId);
    if (!routine.ok) return routine;
    const exercises = await resolveExercises(deps.getExerciseReferences, [routine.value]);
    return logged(
      deps.logger,
      'The workout could not be prepared.',
      andThen(exercises, (resolved) => planOf(routine.value, resolved)),
    );
  };
}
