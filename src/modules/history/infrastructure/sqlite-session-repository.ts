import { and, asc, desc, eq, lt, or, sql } from 'drizzle-orm';

import type { CompletedSetLog, SessionRecord } from '@modules/workout';
import type { ExerciseId, RoutineId, SessionId } from '@shared/domain/ids';
import { andThen, err, map, ok, type Result } from '@shared/domain/result';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { decodeEach, type Decoded } from '@shared/infrastructure/db/stored-decoding';
import { runStorageOperation } from '@shared/infrastructure/db/storage-operation';

import type { SessionPage, SessionPageRequest } from '../application/history-dtos';
import { historyStorageFailed, sessionNotFound } from '../application/history-errors';
import type {
  HistoryStorageError,
  SessionNotFoundError,
  SessionRepository,
} from '../application/session-repository';

import { sessions, sessionSetLogs, type SessionRow } from './history.schema';
import {
  completedSetLogFromRow,
  recordFromRows,
  sessionToRow,
  setLogToRow,
  summaryFromRow,
} from './session-row-mapper';

type Stored<T, E = HistoryStorageError> = Promise<Result<T, E | HistoryStorageError>>;

/** A failed read (`Decoded` reason) stays a storage failure; `notFound` passes through. */
type Operation<T> = Result<T, string | SessionNotFoundError>;

const isNotFound = (error: unknown): error is SessionNotFoundError =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'history.notFound';

/**
 * Runs one synchronous SQLite operation for a port method: a driver exception or a row that cannot
 * be mapped becomes `history.storage` with its cause; `history.notFound` passes through. The
 * promise never rejects (port contract, S4-07).
 */
async function runStorage<T>(
  operation: () => Operation<T>,
): Promise<Result<T, HistoryStorageError | SessionNotFoundError>> {
  return runStorageOperation(operation, (cause) =>
    isNotFound(cause) ? cause : historyStorageFailed(cause),
  );
}

const COMPLETED = 'completed';

/**
 * Adapter (**Repository**, S4-07, ADR-007 §1): `SessionRepository` on SQLite, one row per session
 * and one per set log, mapped by `session-row-mapper.ts` (Data Mapper). Multi-row writes run in one
 * transaction; SQLite foreign keys are off, so deleting a session deletes its logs explicitly.
 */
export class SqliteSessionRepository implements SessionRepository {
  constructor(private readonly database: SqliteDatabase) {}

  save(record: SessionRecord): Stored<void> {
    return this.storage(() => {
      this.database.transaction((transaction) => {
        const inserted = transaction
          .insert(sessions)
          .values(sessionToRow(record))
          .onConflictDoNothing()
          .returning({ id: sessions.id })
          .all();
        if (inserted.length === 0) return;
        record.setLogs.forEach((log) => {
          transaction.insert(sessionSetLogs).values(setLogToRow(record.id, log)).run();
        });
      });
      return ok(undefined);
    });
  }

  get(id: SessionId): Stored<SessionRecord | null> {
    return this.storage(() => {
      const row = this.database.select().from(sessions).where(eq(sessions.id, id)).get();
      return row === undefined ? ok(null) : this.recordOf(row);
    });
  }

  list({ after, limit }: SessionPageRequest): Stored<SessionPage> {
    return this.storage(() => {
      const rows = this.database
        .select({ ...sessionColumns, setCount: completedCount })
        .from(sessions)
        .where(
          after === null
            ? undefined
            : or(
                lt(sessions.startedAt, after.startedAt),
                and(eq(sessions.startedAt, after.startedAt), lt(sessions.id, after.id)),
              ),
        )
        .orderBy(desc(sessions.startedAt), desc(sessions.id))
        .limit(limit + 1)
        .all();
      return map(decodeEach(rows.slice(0, limit), summaryFromRow), (items) => {
        const last = items.at(-1);
        const next =
          rows.length > limit && last !== undefined
            ? Object.freeze({ startedAt: last.startedAt, id: last.id })
            : null;
        return Object.freeze({ items, next });
      });
    });
  }

  replaceSetLog(id: SessionId, log: CompletedSetLog): Stored<void, SessionNotFoundError> {
    return this.changeLog(id, log.origin.stepIndex, () => {
      const { sessionId: _sessionId, stepIndex: _stepIndex, ...columns } = setLogToRow(id, log);
      return this.database
        .update(sessionSetLogs)
        .set(columns)
        .where(logKey(id, log.origin.stepIndex))
        .returning({ stepIndex: sessionSetLogs.stepIndex })
        .all();
    });
  }

  deleteSetLog(id: SessionId, stepIndex: number): Stored<void, SessionNotFoundError> {
    return this.changeLog(id, stepIndex, () =>
      this.database
        .delete(sessionSetLogs)
        .where(logKey(id, stepIndex))
        .returning({ stepIndex: sessionSetLogs.stepIndex })
        .all(),
    );
  }

  delete(id: SessionId): Stored<void, SessionNotFoundError> {
    return runStorage(() =>
      this.database.transaction((transaction) => {
        transaction.delete(sessionSetLogs).where(eq(sessionSetLogs.sessionId, id)).run();
        const deleted = transaction
          .delete(sessions)
          .where(eq(sessions.id, id))
          .returning({ id: sessions.id })
          .all();
        return deleted.length === 0 ? err(sessionNotFound(id)) : ok(undefined);
      }),
    );
  }

  latestOfRoutine(routineId: RoutineId): Stored<SessionRecord | null> {
    return this.storage(() => {
      const row = this.database
        .select()
        .from(sessions)
        .where(eq(sessions.routineId, routineId))
        .orderBy(desc(sessions.startedAt), desc(sessions.id))
        .limit(1)
        .get();
      return row === undefined ? ok(null) : this.recordOf(row);
    });
  }

  latestLogsOf(exerciseIds: readonly ExerciseId[]): Stored<readonly CompletedSetLog[]> {
    return this.storage(() =>
      andThen(
        decodeEach(exerciseIds, (exerciseId) => this.latestLogsOfOne(exerciseId)),
        (lists) => ok(Object.freeze(lists.flat())),
      ),
    );
  }

  /** The completed logs of `exerciseId` in the session of its newest completed log. */
  private latestLogsOfOne(exerciseId: ExerciseId): Decoded<readonly CompletedSetLog[]> {
    const ofExercise = and(
      eq(sessionSetLogs.exerciseId, exerciseId),
      eq(sessionSetLogs.status, COMPLETED),
    );
    const newest = this.database
      .select({ sessionId: sessionSetLogs.sessionId })
      .from(sessionSetLogs)
      .where(ofExercise)
      .orderBy(desc(sessionSetLogs.completedAt))
      .limit(1)
      .get();
    if (newest === undefined) return ok([]);
    const rows = this.database
      .select()
      .from(sessionSetLogs)
      .where(and(ofExercise, eq(sessionSetLogs.sessionId, newest.sessionId)))
      .orderBy(asc(sessionSetLogs.stepIndex))
      .all();
    return decodeEach(rows, completedSetLogFromRow);
  }

  private recordOf(row: SessionRow): Decoded<SessionRecord> {
    const logRows = this.database
      .select()
      .from(sessionSetLogs)
      .where(eq(sessionSetLogs.sessionId, row.id))
      .orderBy(asc(sessionSetLogs.stepIndex))
      .all();
    return recordFromRows(row, logRows);
  }

  /** Changes one log; `notFound` names the session or, when it exists, the step. */
  private changeLog(
    id: SessionId,
    stepIndex: number,
    change: () => readonly unknown[],
  ): Stored<void, SessionNotFoundError> {
    return runStorage(() => {
      if (change().length > 0) return ok(undefined);
      const exists = this.database
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.id, id))
        .get();
      return err(exists === undefined ? sessionNotFound(id) : sessionNotFound(id, stepIndex));
    });
  }

  private storage<T>(operation: () => Decoded<T>): Stored<T> {
    return runStorageOperation(operation, historyStorageFailed);
  }
}

const sessionColumns = {
  id: sessions.id,
  routineId: sessions.routineId,
  routineName: sessions.routineName,
  startedAt: sessions.startedAt,
  endedAt: sessions.endedAt,
  endReason: sessions.endReason,
  totalMs: sessions.totalMs,
  activeMs: sessions.activeMs,
  workMs: sessions.workMs,
  restMs: sessions.restMs,
};

/** Completed logs of the row's session (skipped ones are not counted). */
const completedCount = sql<number>`(SELECT COUNT(*) FROM ${sessionSetLogs} WHERE ${sessionSetLogs.sessionId} = ${sessions.id} AND ${sessionSetLogs.status} = ${COMPLETED})`;

const logKey = (id: SessionId, stepIndex: number) =>
  and(eq(sessionSetLogs.sessionId, id), eq(sessionSetLogs.stepIndex, stepIndex));
