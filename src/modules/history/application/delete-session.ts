import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import { announce, logged } from './history-use-case-support';
import type { SessionChanges } from './session-changes';
import type {
  HistoryStorageError,
  SessionNotFoundError,
  SessionRepository,
} from './session-repository';

/** Use case (S4-14, S4-17): removes the session and its logs; publishes `deleted`. */
export type DeleteSession = (
  id: SessionId,
) => Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;

export const DeleteSessionToken = createToken<DeleteSession>('history.DeleteSession');

export interface DeleteSessionDependencies {
  readonly repository: SessionRepository;
  readonly changes: SessionChanges;
  readonly logger: Logger;
}

export function createDeleteSession(deps: DeleteSessionDependencies): DeleteSession {
  return async (id) => {
    const deleted = await deps.repository.delete(id);
    if (deleted.ok) announce(deps.changes, id, 'deleted');
    return logged(deps.logger, 'The workout could not be deleted.', deleted);
  };
}
