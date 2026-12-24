import type {
  SessionCursor,
  SessionPage,
  SessionPageRequest,
  SessionSummary,
} from '@modules/history/application/history-dtos';
import { historyStorageFailed, sessionNotFound } from '@modules/history/application/history-errors';
import type {
  HistoryStorageError,
  SessionNotFoundError,
  SessionRepository,
} from '@modules/history/application/session-repository';
import type { SessionRecord } from '@modules/workout/domain/session-record';
import type { CompletedSetLog, SetLog } from '@modules/workout/domain/set-log';
import type { ExerciseId, RoutineId, SessionId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

type Stored<T, E = HistoryStorageError> = Promise<Result<T, E>>;

const isCompleted = (log: SetLog): log is CompletedSetLog => log.status === 'completed';

/** Newest first: `startedAt` desc, then `id` desc. */
const newestFirst = (first: SessionRecord, second: SessionRecord): number =>
  second.startedAt - first.startedAt || (second.id < first.id ? -1 : second.id > first.id ? 1 : 0);

/** Whether `record` is listed after the cursor's row (older, or as old with a smaller id). */
const comesAfter = (record: SessionRecord, cursor: SessionCursor): boolean =>
  record.startedAt < cursor.startedAt ||
  (record.startedAt === cursor.startedAt && record.id < cursor.id);

const summaryOf = (record: SessionRecord): SessionSummary =>
  Object.freeze({
    id: record.id,
    routineName: record.routine?.name ?? null,
    startedAt: record.startedAt,
    totalDuration: record.durations.total,
    setCount: record.setLogs.filter(isCompleted).length,
    endedEarly: record.endReason === 'ended',
  });

/**
 * In-memory fake of `SessionRepository` (**Repository**, S4-07): one map of records, passes the
 * contract suite shared with the SQLite adapter. Test helpers: arranged sessions, `failWith`,
 * `failWritesWith`, `recover`, `saveCount`.
 */
export class InMemorySessionRepository implements SessionRepository {
  private readonly sessions = new Map<SessionId, SessionRecord>();
  private failure: unknown = null;
  private writeFailure: unknown = null;
  private saves = 0;

  constructor(initial: readonly SessionRecord[] = []) {
    initial.forEach((record) => this.sessions.set(record.id, record));
  }

  get saveCount(): number {
    return this.saves;
  }

  /** Every method answers `history.storage` with `cause` until `recover()`. */
  failWith(cause: unknown): void {
    this.failure = cause;
  }

  /** Reads keep working; every write answers `history.storage` with `cause` until `recover()`. */
  failWritesWith(cause: unknown): void {
    this.writeFailure = cause;
  }

  recover(): void {
    this.failure = null;
    this.writeFailure = null;
  }

  save(record: SessionRecord): Stored<void> {
    return this.write(() => {
      this.saves += 1;
      if (!this.sessions.has(record.id)) this.sessions.set(record.id, record);
      return ok(undefined);
    });
  }

  get(id: SessionId): Stored<SessionRecord | null> {
    return this.run(() => ok(this.sessions.get(id) ?? null));
  }

  list({ after, limit }: SessionPageRequest): Stored<SessionPage> {
    return this.run(() => {
      const rest = this.ordered().filter((record) => after === null || comesAfter(record, after));
      const items = rest.slice(0, limit);
      const last = items.at(-1);
      const next =
        rest.length > limit && last !== undefined
          ? { startedAt: last.startedAt, id: last.id }
          : null;
      return ok(Object.freeze({ items: Object.freeze(items.map(summaryOf)), next }));
    });
  }

  replaceSetLog(
    id: SessionId,
    log: CompletedSetLog,
  ): Stored<void, HistoryStorageError | SessionNotFoundError> {
    return this.changeLogs(id, log.origin.stepIndex, (logs) =>
      logs.map((each) => (each.origin.stepIndex === log.origin.stepIndex ? log : each)),
    );
  }

  deleteSetLog(
    id: SessionId,
    stepIndex: number,
  ): Stored<void, HistoryStorageError | SessionNotFoundError> {
    return this.changeLogs(id, stepIndex, (logs) =>
      logs.filter((each) => each.origin.stepIndex !== stepIndex),
    );
  }

  delete(id: SessionId): Stored<void, HistoryStorageError | SessionNotFoundError> {
    return this.write(() => (this.sessions.delete(id) ? ok(undefined) : err(sessionNotFound(id))));
  }

  latestOfRoutine(routineId: RoutineId): Stored<SessionRecord | null> {
    return this.run(() =>
      ok(this.ordered().find((record) => record.routine?.id === routineId) ?? null),
    );
  }

  latestLogsOf(exerciseIds: readonly ExerciseId[]): Stored<readonly CompletedSetLog[]> {
    return this.run(() => ok(Object.freeze(exerciseIds.flatMap((id) => this.latestLogsOfOne(id)))));
  }

  private latestLogsOfOne(exerciseId: ExerciseId): readonly CompletedSetLog[] {
    const logsOf = (record: SessionRecord) =>
      record.setLogs.filter(isCompleted).filter((log) => log.exerciseId === exerciseId);
    const latest = [...this.sessions.values()]
      .filter((record) => logsOf(record).length > 0)
      .reduce<{ record: SessionRecord; at: number } | null>((best, record) => {
        const at = Math.max(...logsOf(record).map((log) => log.completedAt));
        return best === null || at > best.at ? { record, at } : best;
      }, null);
    return latest === null ? [] : logsOf(latest.record);
  }

  private ordered(): readonly SessionRecord[] {
    return [...this.sessions.values()].sort(newestFirst);
  }

  private changeLogs(
    id: SessionId,
    stepIndex: number,
    change: (logs: readonly SetLog[]) => readonly SetLog[],
  ): Stored<void, HistoryStorageError | SessionNotFoundError> {
    return this.write(() => {
      const record = this.sessions.get(id);
      if (record === undefined) return err(sessionNotFound(id));
      if (!record.setLogs.some((log) => log.origin.stepIndex === stepIndex)) {
        return err(sessionNotFound(id, stepIndex));
      }
      this.sessions.set(
        id,
        Object.freeze({ ...record, setLogs: Object.freeze(change(record.setLogs)) }),
      );
      return ok(undefined);
    });
  }

  private write<T, E>(operation: () => Result<T, E>): Stored<T, E | HistoryStorageError> {
    return this.writeFailure === null
      ? this.run(operation)
      : Promise.resolve(err(historyStorageFailed(this.writeFailure)));
  }

  private run<T, E>(operation: () => Result<T, E>): Stored<T, E | HistoryStorageError> {
    return Promise.resolve(
      this.failure === null ? operation() : err(historyStorageFailed(this.failure)),
    );
  }
}
