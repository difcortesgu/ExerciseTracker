import { createToken } from '@shared/application/di/token';
import type { RoutineId } from '@shared/domain/ids';
import type { Logger } from '@shared/application/logger';
import { err, ok, type Result } from '@shared/domain/result';

import type { Routine } from '../domain/routine';

import type { RoutineLookupError } from './routine-errors';
import type { RoutineReader } from './routine-repository';
import { logged, routineNotFound } from './routine-use-case-support';

/**
 * Use case: one stored routine for the editor (S2-11); unknown id → `routines.notFound`. Never
 * rejects; failures are logged (`notFound` at `info`, others at `warn`).
 *
 * Phase 2 (core-dev): `createGetRoutine(deps: { reader: RoutineReader; logger: Logger }): GetRoutine`.
 */
export type GetRoutine = (id: RoutineId) => Promise<Result<Routine, RoutineLookupError>>;

export const GetRoutineToken = createToken<GetRoutine>('routines.GetRoutine');

export interface GetRoutineDependencies {
  readonly reader: RoutineReader;
  readonly logger: Logger;
}

async function find(
  reader: RoutineReader,
  id: RoutineId,
): Promise<Result<Routine, RoutineLookupError>> {
  const found = await reader.findById(id);
  if (!found.ok) return found;
  return found.value === null ? err(routineNotFound(id)) : ok(found.value.routine);
}

export function createGetRoutine(deps: GetRoutineDependencies): GetRoutine {
  return async (id) =>
    logged(deps.logger, 'The routine could not be opened.', await find(deps.reader, id));
}
