import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { Result } from '@shared/domain/result';

import type { SessionCursor, SessionPage } from './history-dtos';
import { logged } from './history-use-case-support';
import type { HistoryStorageError, SessionRepository } from './session-repository';

/** Use case (S4-14, S4-16): a page of summaries, newest first; `after: null` = first page. */
export type ListSessions = (
  after: SessionCursor | null,
) => Promise<Result<SessionPage, HistoryStorageError>>;

export const ListSessionsToken = createToken<ListSessions>('history.ListSessions');

/** Sessions per History page (S4-16 loads the next page on scroll). */
export const HISTORY_PAGE_SIZE = 20;

export interface ListSessionsDependencies {
  readonly repository: SessionRepository;
  readonly logger: Logger;
}

export function createListSessions(deps: ListSessionsDependencies): ListSessions {
  return async (after) =>
    logged(
      deps.logger,
      'The workout history could not be listed.',
      await deps.repository.list({ after, limit: HISTORY_PAGE_SIZE }),
    );
}
