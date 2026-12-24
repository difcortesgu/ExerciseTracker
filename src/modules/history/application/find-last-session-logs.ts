import type { LastSessionLogs, LastSessionQuery } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { ok, type Result } from '@shared/domain/result';

import { logged } from './history-use-case-support';
import type { HistoryStorageError, SessionRepository } from './session-repository';

/**
 * Use case (S4-10, Q7, ADR-007 §4): the newest session of the routine plus the per-exercise
 * fallback. Bound to workout's `LastSessionLookupToken` at the composition root (must stay
 * assignable to `LastSessionLookup`).
 */
export type FindLastSessionLogs = (
  query: LastSessionQuery,
) => Promise<Result<LastSessionLogs, HistoryStorageError>>;

export const FindLastSessionLogsToken = createToken<FindLastSessionLogs>(
  'history.FindLastSessionLogs',
);

export interface FindLastSessionLogsDependencies {
  readonly repository: SessionRepository;
  readonly logger: Logger;
}

export function createFindLastSessionLogs(
  deps: FindLastSessionLogsDependencies,
): FindLastSessionLogs {
  const find = async (
    query: LastSessionQuery,
  ): Promise<Result<LastSessionLogs, HistoryStorageError>> => {
    const latest =
      query.routineId === null ? ok(null) : await deps.repository.latestOfRoutine(query.routineId);
    if (!latest.ok) return latest;
    const sameExercise = await deps.repository.latestLogsOf(query.exerciseIds);
    if (!sameExercise.ok) return sameExercise;
    return ok(
      Object.freeze({
        sameRoutine: latest.value?.setLogs ?? Object.freeze([]),
        sameExercise: sameExercise.value,
      }),
    );
  };
  return async (query) =>
    logged(deps.logger, 'The last session could not be read for prefill.', await find(query));
}
