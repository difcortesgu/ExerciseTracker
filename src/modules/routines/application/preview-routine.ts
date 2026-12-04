import type { GetExerciseReferences } from '@modules/exercises';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { map, type Result } from '@shared/domain/result';

import type { Routine } from '../domain/routine';

import type { RoutineExercises, RoutinePreview } from './routine-dtos';
import type { RoutineExercisesError } from './routine-errors';
import { inspectRoutine, numberedPreviewSteps, resolveExercises } from './routine-inspection';
import { logged } from './routine-use-case-support';

/**
 * Use case: the live preview (S2-13, S2-23, A7). Ready → the step list from the shared
 * `flattenRoutine` (S2-01), numbered from 1, each work step with its resolved exercise, plus the
 * estimate; Draft → the issues and no steps. Never writes, never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createPreviewRoutine(deps: { getExerciseReferences: GetExerciseReferences;
 * logger: Logger }): PreviewRoutine`.
 */
export type PreviewRoutine = (
  routine: Routine,
) => Promise<Result<RoutinePreview, RoutineExercisesError>>;

export const PreviewRoutineToken = createToken<PreviewRoutine>('routines.PreviewRoutine');

export interface PreviewRoutineDependencies {
  readonly getExerciseReferences: GetExerciseReferences;
  readonly logger: Logger;
}

function previewOf(routine: Routine, exercises: RoutineExercises): RoutinePreview {
  const inspection = inspectRoutine(routine, exercises);
  return Object.freeze(
    inspection.status === 'ready'
      ? {
          status: 'ready',
          estimate: inspection.estimate,
          steps: numberedPreviewSteps(inspection.steps, exercises),
        }
      : inspection,
  );
}

export function createPreviewRoutine(deps: PreviewRoutineDependencies): PreviewRoutine {
  return async (routine) => {
    const exercises = await resolveExercises(deps.getExerciseReferences, [routine]);
    return logged(
      deps.logger,
      'The routine preview could not be shown.',
      map(exercises, (resolved) => previewOf(routine, resolved)),
    );
  };
}
