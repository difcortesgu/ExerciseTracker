import { useCallback, useState } from 'react';

import { useDependency } from '@core/presentation';
import { useRefreshOnReturn, useResultLoader, type LoadState } from '@shared/ui';

import type { SessionCursor, SessionSummary } from '../application/history-dtos';
import { ListSessionsToken } from '../application/list-sessions';
import type { HistoryStorageError } from '../application/session-repository';

/** What the list shows after the first page: the pages loaded since, and how the next one is going. */
interface MorePages {
  readonly items: readonly SessionSummary[];
  /** The cursor to ask next; `undefined` until a further page was read (then the first page's). */
  readonly next: SessionCursor | null | undefined;
  readonly status: 'idle' | 'loading' | 'failed';
}

const NO_MORE_PAGES: MorePages = Object.freeze({ items: [], next: undefined, status: 'idle' });

export interface SessionList {
  /** All pages read so far, newest first. */
  readonly state: LoadState<readonly SessionSummary[], HistoryStorageError>;
  /** A further page is being read, or failed (the rows already shown stay). */
  readonly moreStatus: MorePages['status'];
  /** Reads the next page, if there is one and none is being read (end of the list reached). */
  readonly loadMore: () => void;
  /** First page again (Retry, or the tab shown again). */
  readonly reload: () => void;
}

/**
 * View model (MVVM) of the History tab (S4-16): the first page through `ListSessions`, further
 * pages appended with its keyset cursor, the first page again whenever the tab is shown again
 * (a session may have been deleted or added meanwhile).
 */
export function useSessionList(): SessionList {
  const listSessions = useDependency(ListSessionsToken);
  const firstPage = useResultLoader(useCallback(() => listSessions(null), [listSessions]));
  const [more, setMore] = useState<MorePages>(NO_MORE_PAGES);

  const reloadFirstPage = firstPage.reload;
  const reload = useCallback(() => {
    setMore(NO_MORE_PAGES);
    reloadFirstPage();
  }, [reloadFirstPage]);
  useRefreshOnReturn(reload);

  const cursor =
    more.next === undefined
      ? firstPage.state.status === 'loaded'
        ? firstPage.state.value.next
        : null
      : more.next;

  const loadMore = useCallback(() => {
    if (cursor === null || more.status === 'loading') return;
    setMore((current) => ({ ...current, status: 'loading' }));
    void listSessions(cursor).then((result) =>
      setMore((current) =>
        result.ok
          ? {
              items: [...current.items, ...result.value.items],
              next: result.value.next,
              status: 'idle',
            }
          : { ...current, status: 'failed' },
      ),
    );
  }, [cursor, more.status, listSessions]);

  const state: SessionList['state'] =
    firstPage.state.status === 'loaded'
      ? { status: 'loaded', value: [...firstPage.state.value.items, ...more.items] }
      : firstPage.state;
  return { state, moreStatus: more.status, loadMore, reload };
}
