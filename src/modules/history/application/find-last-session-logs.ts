import type { LastSessionLogs, LastSessionQuery } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { HistoryStorageError } from './session-repository';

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
