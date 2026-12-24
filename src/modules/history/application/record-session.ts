import type { SessionRecord } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { ok, type Result } from '@shared/domain/result';

import { announce, logged } from './history-use-case-support';
import type { SessionChanges } from './session-changes';
import type { HistoryStorageError, SessionRepository } from './session-repository';

/**
 * Use case (S4-08, ADR-007 §2): saves a finished workout (idempotent by id) and publishes
 * `SessionChanged` (`recorded`, once). Bound to workout's `SessionRecorderToken` at the
 * composition root, so it must stay assignable to `SessionRecorder` (tsc checks the binding).
 */
export type RecordSession = (record: SessionRecord) => Promise<Result<void, HistoryStorageError>>;

export const RecordSessionToken = createToken<RecordSession>('history.RecordSession');

export interface RecordSessionDependencies {
  readonly repository: SessionRepository;
  readonly changes: SessionChanges;
  readonly logger: Logger;
}

/** Publishes only when the record was not stored yet, so a retried save announces it once. */
export function createRecordSession(deps: RecordSessionDependencies): RecordSession {
  const save = async (record: SessionRecord): Promise<Result<void, HistoryStorageError>> => {
    const existing = await deps.repository.get(record.id);
    if (!existing.ok) return existing;
    if (existing.value !== null) return ok(undefined);
    const saved = await deps.repository.save(record);
    if (saved.ok) announce(deps.changes, record.id, 'recorded');
    return saved;
  };
  return async (record) =>
    logged(deps.logger, 'The workout could not be saved.', await save(record));
}
