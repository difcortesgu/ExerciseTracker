import { createToken } from '@shared/application/di/token';
import type { RoutineId } from '@shared/domain/ids';
import type { Clock } from '@shared/application/clock';
import type { Logger } from '@shared/application/logger';
import { err, map, type Result } from '@shared/domain/result';

import { copyRoutine, suggestCopyName } from '../domain/routine-copy';
import type { NodeIdSource } from '../domain/routine-node-factory';

import type { RoutineLookupError } from './routine-errors';
import type { RoutineReader, RoutineWriter } from './routine-repository';
import { logged, routineNotFound } from './routine-use-case-support';

/**
 * Use case: duplicate a stored routine and store the copy immediately (S2-09, S2-11): `copyRoutine`
 * with the name from `suggestCopyName` against every stored routine's name, saved with
 * `clock.now()` (so it is listed first). Unknown id → `routines.notFound`. Returns the copy's id.
 * Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createDuplicateRoutine(deps: { reader: RoutineReader; writer: RoutineWriter;
 * newId: NodeIdSource; clock: Clock; logger: Logger }): DuplicateRoutine`.
 */
export type DuplicateRoutine = (id: RoutineId) => Promise<Result<RoutineId, RoutineLookupError>>;

export const DuplicateRoutineToken = createToken<DuplicateRoutine>('routines.DuplicateRoutine');

export interface DuplicateRoutineDependencies {
  readonly reader: RoutineReader;
  readonly writer: RoutineWriter;
  readonly newId: NodeIdSource;
  readonly clock: Clock;
  readonly logger: Logger;
}

async function duplicate(
  deps: DuplicateRoutineDependencies,
  id: RoutineId,
): Promise<Result<RoutineId, RoutineLookupError>> {
  const stored = await deps.reader.list();
  if (!stored.ok) return stored;
  const routines = stored.value.map(({ routine }) => routine);
  const original = routines.find((routine) => routine.id === id);
  if (original === undefined) return err(routineNotFound(id));
  const name = suggestCopyName(
    original.name,
    routines.map((routine) => routine.name),
  );
  const copy = copyRoutine(original, deps.newId, name);
  return map(await deps.writer.save(copy, deps.clock.now()), () => copy.id);
}

export function createDuplicateRoutine(deps: DuplicateRoutineDependencies): DuplicateRoutine {
  return async (id) =>
    logged(deps.logger, 'The routine could not be duplicated.', await duplicate(deps, id));
}
