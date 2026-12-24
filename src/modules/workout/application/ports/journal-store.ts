import { createToken } from '@shared/application/di/token';
import { describeCause } from '@shared/domain/describe-cause';
import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { RecordedCommand } from '../../domain/player-commands';
import type { SessionRoutine } from '../../domain/session-record';
import type { SetLog } from '../../domain/set-log';
import type { Timeline, TimelineExercise } from '../../domain/timeline';

/**
 * The journal of the workout in progress (ADR-006 §2, ADR-007 §3): the plan snapshot plus an
 * append-only log. Replaying it (`TimerEngine.replay` + `advanceTo(now)`, the set-log book, the
 * quick-workout entries) rebuilds the session after Android killed the process (S4-09).
 */
export type JournalHeader = TimedJournalHeader | QuickJournalHeader;

/**
 * Created when the journal begins and reused by every record built from it (live, resumed or
 * saved as interrupted), so a journal that outlives its save is stored once (R1, idempotent
 * `SessionRecorder`).
 */
interface JournalSession {
  readonly sessionId: SessionId;
}

export interface TimedJournalHeader extends JournalSession {
  readonly kind: 'timed';
  readonly routine: SessionRoutine;
  /** The timeline as played (the routine may change or be deleted meanwhile). */
  readonly timeline: Timeline;
  readonly startedAt: Instant;
}

export interface QuickJournalHeader extends JournalSession {
  readonly kind: 'quick';
  readonly startedAt: Instant;
}

/** One appended entry, in the order it happened. */
export type JournalEntry =
  | { readonly type: 'command'; readonly command: RecordedCommand }
  /** A set log as stored by `logSet` or the book; on replay the latest entry per step wins. */
  | { readonly type: 'setLog'; readonly log: SetLog }
  /** Quick workout (S4-15): an exercise added ad hoc, with the name it had then. */
  | { readonly type: 'exerciseAdded'; readonly exercise: TimelineExercise; readonly at: Instant }
  /** Quick workout: Finish (`completed`) or End (`ended`) at `at`. */
  | {
      readonly type: 'quickFinished';
      readonly reason: 'completed' | 'ended';
      readonly at: Instant;
    };

export interface Journal {
  readonly header: JournalHeader;
  readonly entries: readonly JournalEntry[];
}

/** The journal could not be written, read or removed (`details.cause`). */
export type JournalStorageError = DomainError<'workout.journalStorage'>;

/** A stored journal could not be decoded (`details.reason`); it can only be discarded. */
export type JournalCorruptError = DomainError<'workout.journalCorrupt'>;

/**
 * Port (ADR-007 §3, S4-09): at most one journal exists. **Synchronous** on purpose: the session's
 * `dispatch` / `logSet` are synchronous and the entry must be durable before they return, in
 * order, without a write queue; the SQLite adapter uses the synchronous drizzle database
 * (`SqliteDatabase`, `'sync'` mode) and writes one small row per entry. Adapter:
 * `workout/infrastructure/sqlite-journal-store.ts`; fake: `test/fakes/in-memory-journal-store.ts`;
 * both pass `test/contracts/workout/journal-store.contract.ts`. Never throws.
 */
export interface JournalStore {
  /** Replaces any journal with a new one that has no entries. */
  begin(header: JournalHeader): Result<void, JournalStorageError>;
  /** Appends one entry to the current journal (`workout.journalStorage` if there is none). */
  append(entry: JournalEntry): Result<void, JournalStorageError>;
  /** The current journal, `null` if there is none. */
  load(): Result<Journal | null, JournalStorageError | JournalCorruptError>;
  /** Removes the journal (no error if there is none). */
  clear(): Result<void, JournalStorageError>;
}

export const journalStorageFailed = (cause: unknown): JournalStorageError =>
  domainError('workout.journalStorage', 'The workout in progress could not be stored.', {
    cause: describeCause(cause),
  });

export const journalCorrupt = (reason: string): JournalCorruptError =>
  domainError('workout.journalCorrupt', 'The stored workout in progress cannot be read.', {
    reason,
  });

export const JournalStoreToken = createToken<JournalStore>('workout.JournalStore');
