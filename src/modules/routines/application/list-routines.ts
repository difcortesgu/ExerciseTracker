import { createToken } from '@shared/application/di/token';
import type { GetExerciseReferences } from '@modules/exercises';
import type { Logger } from '@shared/application/logger';
import { map, type Result } from '@shared/domain/result';

import { countExerciseSteps } from '../domain/routine-iterator';

import type { RoutineExercises, RoutineListItem } from './routine-dtos';
import type { ListRoutinesError } from './routine-errors';
import { inspectRoutine, resolveExercises } from './routine-inspection';
import type { RoutineReader, StoredRoutine } from './routine-repository';
import { logged } from './routine-use-case-support';

/**
 * Use case: the routines list (S2-11, S2-16, A4): every stored routine as a list item, newest
 * `updatedAt` first (ties: by id, so the order is stable). Readiness per routine through
 * `checkReadiness` with **one** exercises lookup for all routines together; Ready rows carry the
 * estimate (shared `flattenRoutine` + `estimateDuration`). Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createListRoutines(deps: { reader: RoutineReader; getExerciseReferences:
 * GetExerciseReferences; logger: Logger }): ListRoutines`.
 */
export type ListRoutines = () => Promise<Result<readonly RoutineListItem[], ListRoutinesError>>;

export const ListRoutinesToken = createToken<ListRoutines>('routines.ListRoutines');

export interface ListRoutinesDependencies {
  readonly reader: RoutineReader;
  readonly getExerciseReferences: GetExerciseReferences;
  readonly logger: Logger;
}

function listItem(
  { routine, updatedAt }: StoredRoutine,
  exercises: RoutineExercises,
): RoutineListItem {
  const inspection = inspectRoutine(routine, exercises);
  return Object.freeze({
    id: routine.id,
    name: routine.name,
    readiness: Object.freeze(
      inspection.status === 'ready'
        ? { status: 'ready', estimate: inspection.estimate }
        : { status: 'draft', problemCount: inspection.issues.length },
    ),
    exerciseCount: countExerciseSteps(routine),
    updatedAt,
  });
}

/** Newest first (A4); equal instants by id, so the order is stable. */
const newestFirst = (first: StoredRoutine, second: StoredRoutine): number =>
  second.updatedAt - first.updatedAt || first.routine.id.localeCompare(second.routine.id);

async function list(
  deps: ListRoutinesDependencies,
): Promise<Result<readonly RoutineListItem[], ListRoutinesError>> {
  const stored = await deps.reader.list();
  if (!stored.ok) return stored;
  const routines = [...stored.value].sort(newestFirst);
  const exercises = await resolveExercises(
    deps.getExerciseReferences,
    routines.map(({ routine }) => routine),
  );
  return map(exercises, (resolved) =>
    Object.freeze(routines.map((entry) => listItem(entry, resolved))),
  );
}

export function createListRoutines(deps: ListRoutinesDependencies): ListRoutines {
  return async () => logged(deps.logger, 'The routines could not be listed.', await list(deps));
}
