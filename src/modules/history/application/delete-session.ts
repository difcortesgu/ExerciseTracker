import { createToken } from '@shared/application/di/token';
import type { SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { HistoryStorageError, SessionNotFoundError } from './session-repository';

/** Use case (S4-14, S4-17): removes the session and its logs; publishes `deleted`. */
export type DeleteSession = (
  id: SessionId,
) => Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;

export const DeleteSessionToken = createToken<DeleteSession>('history.DeleteSession');
