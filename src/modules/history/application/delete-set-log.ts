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

/** Use case (S4-14, S4-17): removes one log (the session stays, Q3); publishes `setLogDeleted`. */
export type DeleteSetLog = (
  sessionId: SessionId,
  stepIndex: number,
) => Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;

export const DeleteSetLogToken = createToken<DeleteSetLog>('history.DeleteSetLog');

export interface DeleteSetLogDependencies {
  readonly repository: SessionRepository;
  readonly changes: SessionChanges;
  readonly logger: Logger;
}

export function createDeleteSetLog(deps: DeleteSetLogDependencies): DeleteSetLog {
  return async (sessionId, stepIndex) => {
    const deleted = await deps.repository.deleteSetLog(sessionId, stepIndex);
    if (deleted.ok) announce(deps.changes, sessionId, 'setLogDeleted');
    return logged(deps.logger, 'The set could not be deleted.', deleted);
  };
}
