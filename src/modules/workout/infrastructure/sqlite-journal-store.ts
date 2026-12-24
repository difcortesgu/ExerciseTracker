import { asc } from 'drizzle-orm';

import { err, ok, type Result } from '@shared/domain/result';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { decodeEach } from '@shared/infrastructure/db/stored-decoding';

import {
  journalCorrupt,
  journalStorageFailed,
  type Journal,
  type JournalCorruptError,
  type JournalEntry,
  type JournalHeader,
  type JournalStorageError,
  type JournalStore,
} from '../application/ports/journal-store';

import {
  decodeJournalEntry,
  decodeJournalHeader,
  encodeJournalEntry,
  encodeJournalHeader,
  JOURNAL_FORMAT_VERSION,
} from './journal-codec';
import { JOURNAL_ROW_ID, workoutJournal, workoutJournalEntries } from './journal.schema';

/**
 * Adapter (**Repository**, S4-09, ADR-007 §3): the `JournalStore` on the synchronous SQLite
 * database. One small insert per entry, so `dispatch` / `logSet` stay synchronous and durable in
 * order; a driver exception is `workout.journalStorage`, a row the codec cannot decode is
 * `workout.journalCorrupt`. Never throws.
 */
export class SqliteJournalStore implements JournalStore {
  constructor(private readonly database: SqliteDatabase) {}

  begin(header: JournalHeader): Result<void, JournalStorageError> {
    return this.run(() => {
      this.database.transaction((transaction) => {
        transaction.delete(workoutJournalEntries).run();
        transaction.delete(workoutJournal).run();
        transaction
          .insert(workoutJournal)
          .values({
            id: JOURNAL_ROW_ID,
            version: JOURNAL_FORMAT_VERSION,
            header: encodeJournalHeader(header),
          })
          .run();
      });
      return ok(undefined);
    });
  }

  append(entry: JournalEntry): Result<void, JournalStorageError> {
    return this.run(() => {
      if (this.database.select().from(workoutJournal).get() === undefined) {
        return err(journalStorageFailed('There is no journal to append to.'));
      }
      this.database
        .insert(workoutJournalEntries)
        .values({ type: entry.type, payload: encodeJournalEntry(entry) })
        .run();
      return ok(undefined);
    });
  }

  load(): Result<Journal | null, JournalStorageError | JournalCorruptError> {
    return this.run(() => {
      const row = this.database.select().from(workoutJournal).get();
      if (row === undefined) return ok(null);
      const header = decodeJournalHeader(row.header, row.version);
      if (!header.ok) return err(journalCorrupt(header.error));
      const rows = this.database
        .select()
        .from(workoutJournalEntries)
        .orderBy(asc(workoutJournalEntries.seq))
        .all();
      const entries = decodeEach(rows, ({ payload }) => decodeJournalEntry(payload));
      if (!entries.ok) return err(journalCorrupt(entries.error));
      return ok(Object.freeze({ header: header.value, entries: entries.value }));
    });
  }

  clear(): Result<void, JournalStorageError> {
    return this.run(() => {
      this.database.transaction((transaction) => {
        transaction.delete(workoutJournalEntries).run();
        transaction.delete(workoutJournal).run();
      });
      return ok(undefined);
    });
  }

  private run<T, E>(operation: () => Result<T, E>): Result<T, E | JournalStorageError> {
    try {
      return operation();
    } catch (cause) {
      return err(journalStorageFailed(cause));
    }
  }
}
