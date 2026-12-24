import type { SessionRecord } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { HistoryStorageError } from './session-repository';

/**
 * Use case (S4-08, ADR-007 §2): saves a finished workout (idempotent by id) and publishes
 * `SessionChanged` (`recorded`, once). Bound to workout's `SessionRecorderToken` at the
 * composition root, so it must stay assignable to `SessionRecorder` (tsc checks the binding).
 */
export type RecordSession = (record: SessionRecord) => Promise<Result<void, HistoryStorageError>>;

export const RecordSessionToken = createToken<RecordSession>('history.RecordSession');
