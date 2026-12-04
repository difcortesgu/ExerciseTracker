import type { GetExerciseReferences } from '@modules/exercises';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { map, type Result } from '@shared/domain/result';

import type { Routine } from '../domain/routine';

import type { RoutineCheck } from './routine-dtos';
import type { RoutineExercisesError } from './routine-errors';
import { resolveExercises, routineCheckOf } from './routine-inspection';
import { logged } from './routine-use-case-support';

/**
 * Use case: readiness of a routine, saved or still being edited in memory (S2-13): one exercises
 * lookup for every distinct referenced id, then `checkReadiness`; Ready → the estimate (shared
 * `flattenRoutine` + `estimateDuration`). Never writes, never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createCheckRoutine(deps: { getExerciseReferences: GetExerciseReferences;
 * logger: Logger }): CheckRoutine`. The resolution of exercises and the readiness/estimate step are
 * shared with `PreviewRoutine`, `SaveRoutine` and `ListRoutines` through one application helper
 * (no second copy).
 */
export type CheckRoutine = (
  routine: Routine,
) => Promise<Result<RoutineCheck, RoutineExercisesError>>;

export const CheckRoutineToken = createToken<CheckRoutine>('routines.CheckRoutine');

export interface CheckRoutineDependencies {
  readonly getExerciseReferences: GetExerciseReferences;
  readonly logger: Logger;
}

export function createCheckRoutine(deps: CheckRoutineDependencies): CheckRoutine {
  return async (routine) => {
    const exercises = await resolveExercises(deps.getExerciseReferences, [routine]);
    return logged(
      deps.logger,
      'The routine could not be checked.',
      map(exercises, (resolved) => routineCheckOf(routine, resolved)),
    );
  };
}
