import type { Logger } from '@shared/application/logger';
import type { Result } from '@shared/domain/result';

import type {
  JournalEntry,
  JournalHeader,
  JournalStorageError,
  JournalStore,
} from '../ports/journal-store';

/** What a session writes to its journal; failures never reach the session. */
export interface SessionJournal {
  begin(header: JournalHeader): void;
  append(entry: JournalEntry): void;
  clear(): void;
}

/**
 * The workout's side of the `JournalStore` (S4-09, ADR-007 §3): the timer must never stop for
 * persistence, so a failed write is logged and reported once through `onFailure` (the session
 * shows the `progressNotSaved` notice), and the workout continues.
 */
export function createSessionJournal(
  store: JournalStore,
  logger: Logger,
  onFailure: () => void,
): SessionJournal {
  const checked = (written: Result<void, JournalStorageError>): void => {
    if (written.ok) return;
    logger.warn('The workout in progress could not be stored.', { code: written.error.code });
    onFailure();
  };
  return Object.freeze({
    begin: (header: JournalHeader) => checked(store.begin(header)),
    append: (entry: JournalEntry) => checked(store.append(entry)),
    clear: () => checked(store.clear()),
  });
}
