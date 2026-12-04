import { createToken } from '@shared/application/di/token';
import type { RoutineId } from '@shared/domain/ids';
import type { Logger } from '@shared/application/logger';
import { andThen, err, ok, type Result } from '@shared/domain/result';

import type { RoutineLookupError } from './routine-errors';
import type { RoutineWriter } from './routine-repository';
import { logged, routineNotFound } from './routine-use-case-support';

/**
 * Use case: hard-delete a routine (S2-11, A10); unknown id (`writer.delete` → `false`) →
 * `routines.notFound`. Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createDeleteRoutine(deps: { writer: RoutineWriter; logger: Logger }): DeleteRoutine`.
 */
export type DeleteRoutine = (id: RoutineId) => Promise<Result<void, RoutineLookupError>>;

export const DeleteRoutineToken = createToken<DeleteRoutine>('routines.DeleteRoutine');

export interface DeleteRoutineDependencies {
  readonly writer: RoutineWriter;
  readonly logger: Logger;
}

export function createDeleteRoutine(deps: DeleteRoutineDependencies): DeleteRoutine {
  return async (id) => {
    const outcome = andThen(await deps.writer.delete(id), (deleted) =>
      deleted ? ok(undefined) : err(routineNotFound(id)),
    );
    return logged(deps.logger, 'The routine could not be deleted.', outcome);
  };
}
