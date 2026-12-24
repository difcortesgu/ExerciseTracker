import {
  journalCorrupt,
  journalStorageFailed,
  type Journal,
  type JournalCorruptError,
  type JournalEntry,
  type JournalHeader,
  type JournalStorageError,
  type JournalStore,
} from '@modules/workout/application/ports/journal-store';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * In-memory fake of `JournalStore` (S4-09): one journal, passes the contract suite shared with the
 * SQLite adapter. Test helpers: `failWith` / `failClearWith` / `recover`, `corrupt(reason)` (a stored journal that
 * cannot be decoded), `entries` / `hasJournal` for assertions.
 */
export class InMemoryJournalStore implements JournalStore {
  private journal: Journal | null = null;
  private corruption: string | null = null;
  private failure: unknown = null;
  private clearFailure: unknown = null;

  constructor(initial: Journal | null = null) {
    this.journal = initial;
  }

  get entries(): readonly JournalEntry[] {
    return this.journal?.entries ?? [];
  }

  get hasJournal(): boolean {
    return this.journal !== null || this.corruption !== null;
  }

  failWith(cause: unknown): void {
    this.failure = cause;
  }

  /** Only `clear` fails (e.g. the journal outlives a successful save). */
  failClearWith(cause: unknown): void {
    this.clearFailure = cause;
  }

  recover(): void {
    this.failure = null;
    this.clearFailure = null;
  }

  corrupt(reason: string): void {
    this.corruption = reason;
  }

  begin(header: JournalHeader): Result<void, JournalStorageError> {
    return this.run(() => {
      this.corruption = null;
      this.journal = Object.freeze({ header, entries: Object.freeze([]) });
      return ok(undefined);
    });
  }

  append(entry: JournalEntry): Result<void, JournalStorageError> {
    return this.run(() => {
      if (this.journal === null) return err(journalStorageFailed('There is no journal.'));
      this.journal = Object.freeze({
        header: this.journal.header,
        entries: Object.freeze([...this.journal.entries, entry]),
      });
      return ok(undefined);
    });
  }

  load(): Result<Journal | null, JournalStorageError | JournalCorruptError> {
    return this.run(() =>
      this.corruption === null ? ok(this.journal) : err(journalCorrupt(this.corruption)),
    );
  }

  clear(): Result<void, JournalStorageError> {
    return this.run(() => {
      if (this.clearFailure !== null) return err(journalStorageFailed(this.clearFailure));
      this.journal = null;
      this.corruption = null;
      return ok(undefined);
    });
  }

  private run<T, E>(operation: () => Result<T, E>): Result<T, E | JournalStorageError> {
    return this.failure === null ? operation() : err(journalStorageFailed(this.failure));
  }
}
