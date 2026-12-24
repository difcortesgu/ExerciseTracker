import type { DeleteSession } from '@modules/history/application/delete-session';
import type { DeleteSetLog } from '@modules/history/application/delete-set-log';
import type { GetSession } from '@modules/history/application/get-session';
import type {
  SessionDetail,
  SessionPage,
  SessionSummary,
} from '@modules/history/application/history-dtos';
import type { ListSessions } from '@modules/history/application/list-sessions';
import type { HistoryStorageError } from '@modules/history/application/session-repository';
import type { UpdateSetLog } from '@modules/history/application/update-set-log';
import { validateSetLogValues, type SetLog, type SetLogValues } from '@modules/workout';
import { domainError } from '@shared/domain/domain-error';
import type { SessionId } from '@shared/domain/ids';
import { err, ok } from '@shared/domain/result';

/**
 * Fake of the History use cases for screen tests (Sprint 4, S4-16, S4-17): a few sessions in
 * memory, paged like `ListSessions` (newest first, keyset cursor), edits applied like the real
 * `UpdateSetLog` / `DeleteSetLog` / `DeleteSession` (the S3-10 validation is the real one), every
 * call recorded, and storage failures that can be switched on to test error states.
 */
export interface FakeSession {
  readonly summary: SessionSummary;
  readonly detail: SessionDetail;
}

export interface RecordedUpdate {
  readonly sessionId: SessionId;
  readonly stepIndex: number;
  readonly values: SetLogValues;
}

export const storageFailure = (): HistoryStorageError =>
  domainError('history.storage', 'SQLITE_BUSY');

const stepOf = (log: SetLog): number => log.origin.stepIndex;

export class FakeHistoryUseCases {
  private sessions: readonly FakeSession[];
  private failing = false;
  private stalled = false;
  readonly updates: RecordedUpdate[] = [];
  readonly deletedLogs: { readonly sessionId: SessionId; readonly stepIndex: number }[] = [];
  readonly deletedSessions: SessionId[] = [];
  readonly listCalls: (SessionId | null)[] = [];

  /** `pageSize`: how many summaries one `listSessions` call returns. */
  constructor(
    sessions: readonly FakeSession[] = [],
    private readonly pageSize = 20,
  ) {
    this.sessions = sessions;
  }

  /** Every following call answers `history.storage` until `recover()`. */
  failStorage(): void {
    this.failing = true;
  }

  recover(): void {
    this.failing = false;
  }

  /** Lists and detail reads never answer (to test loading states). */
  stall(): void {
    this.stalled = true;
  }

  readonly listSessions: ListSessions = (after) => {
    this.listCalls.push(after?.id ?? null);
    if (this.stalled) return new Promise(() => undefined);
    if (this.failing) return Promise.resolve(err(storageFailure()));
    const start = after === null ? 0 : this.indexAfter(after.id);
    const items = this.sessions.slice(start, start + this.pageSize).map(({ summary }) => summary);
    const last = items[items.length - 1];
    const hasMore = start + items.length < this.sessions.length;
    const page: SessionPage = {
      items,
      next: hasMore && last !== undefined ? { startedAt: last.startedAt, id: last.id } : null,
    };
    return Promise.resolve(ok(page));
  };

  readonly getSession: GetSession = (id) => {
    if (this.stalled) return new Promise(() => undefined);
    if (this.failing) return Promise.resolve(err(storageFailure()));
    const found = this.sessions.find(({ summary }) => summary.id === id);
    return Promise.resolve(
      found === undefined
        ? err(domainError('history.notFound', 'No such session.', { sessionId: id }))
        : ok(found.detail),
    );
  };

  readonly updateSetLog: UpdateSetLog = ({ sessionId, stepIndex, values }) => {
    this.updates.push({ sessionId, stepIndex, values });
    if (this.failing) return Promise.resolve(err(storageFailure()));
    const group = this.sessions
      .find(({ summary }) => summary.id === sessionId)
      ?.detail.groups.find(({ logs }) => logs.some((log) => stepOf(log) === stepIndex));
    if (group === undefined) {
      return Promise.resolve(err(domainError('history.notFound', 'No such set log.')));
    }
    const valid = validateSetLogValues(values, group.fields);
    if (!valid.ok) return Promise.resolve(err(valid.error));
    this.sessions = this.sessions.map((session) =>
      session.summary.id === sessionId
        ? changeLog(session, stepIndex, (log) =>
            log.status === 'completed' ? { ...log, values: valid.value } : log,
          )
        : session,
    );
    return Promise.resolve(ok(undefined));
  };

  readonly deleteSetLog: DeleteSetLog = (sessionId, stepIndex) => {
    this.deletedLogs.push({ sessionId, stepIndex });
    if (this.failing) return Promise.resolve(err(storageFailure()));
    this.sessions = this.sessions.map((session) =>
      session.summary.id === sessionId ? withoutLog(session, stepIndex) : session,
    );
    return Promise.resolve(ok(undefined));
  };

  readonly deleteSession: DeleteSession = (id) => {
    this.deletedSessions.push(id);
    if (this.failing) return Promise.resolve(err(storageFailure()));
    this.sessions = this.sessions.filter(({ summary }) => summary.id !== id);
    return Promise.resolve(ok(undefined));
  };

  private indexAfter(id: SessionId): number {
    return this.sessions.findIndex(({ summary }) => summary.id === id) + 1;
  }
}

function changeLog(
  session: FakeSession,
  stepIndex: number,
  change: (log: SetLog) => SetLog,
): FakeSession {
  const apply = (log: SetLog) => (stepOf(log) === stepIndex ? change(log) : log);
  const groups = session.detail.groups.map((group) => ({ ...group, logs: group.logs.map(apply) }));
  const setLogs = session.detail.session.setLogs.map(apply);
  return { ...session, detail: { session: { ...session.detail.session, setLogs }, groups } };
}

function withoutLog(session: FakeSession, stepIndex: number): FakeSession {
  const groups = session.detail.groups
    .map((group) => ({ ...group, logs: group.logs.filter((log) => stepOf(log) !== stepIndex) }))
    .filter((group) => group.logs.length > 0);
  const setLogs = session.detail.session.setLogs.filter((log) => stepOf(log) !== stepIndex);
  return { ...session, detail: { session: { ...session.detail.session, setLogs }, groups } };
}
