import { createToken } from '@shared/application/di/token';
import type { SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { HistoryStorageError, SessionNotFoundError } from './session-repository';

/** Use case (S4-14, S4-17): removes one log (the session stays, Q3); publishes `setLogDeleted`. */
export type DeleteSetLog = (
  sessionId: SessionId,
  stepIndex: number,
) => Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;

export const DeleteSetLogToken = createToken<DeleteSetLog>('history.DeleteSetLog');
