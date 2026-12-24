import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { SessionCursor, SessionPage } from './history-dtos';
import type { HistoryStorageError } from './session-repository';

/** Use case (S4-14, S4-16): a page of summaries, newest first; `after: null` = first page. */
export type ListSessions = (
  after: SessionCursor | null,
) => Promise<Result<SessionPage, HistoryStorageError>>;

export const ListSessionsToken = createToken<ListSessions>('history.ListSessions');
