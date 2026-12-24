import { describeCause } from '@shared/domain/describe-cause';
import { domainError } from '@shared/domain/domain-error';
import type { SessionId } from '@shared/domain/ids';

import type { HistoryStorageError, SessionNotFoundError } from './session-repository';

/** The `history.storage` error every session repository implementation returns (S4-07). */
export function historyStorageFailed(cause: unknown): HistoryStorageError {
  return domainError('history.storage', 'Your workout history could not be read or saved.', {
    cause: describeCause(cause),
  });
}

/** No session `sessionId`, or no set log `stepIndex` in it. */
export function sessionNotFound(sessionId: SessionId, stepIndex?: number): SessionNotFoundError {
  return stepIndex === undefined
    ? domainError('history.notFound', 'This workout is no longer in your history.', { sessionId })
    : domainError('history.notFound', 'This set is no longer in your history.', {
        sessionId,
        stepIndex,
      });
}
