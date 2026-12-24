import type { CompletedSetLog, SessionRecord } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { ExerciseId, RoutineId, SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { SessionPage, SessionPageRequest } from './history-dtos';

/** Reading or writing saved sessions failed (`details.cause`). */
export type HistoryStorageError = DomainError<'history.storage'>;

/** No session with `details.sessionId` (or no set log `details.stepIndex` in it). */
export type SessionNotFoundError = DomainError<'history.notFound'>;

/**
 * Port (**Repository**, S4-07, ADR-007 §1): saved sessions and their set logs, in the history
 * tables (`sessions`, `session_set_logs`). Adapter: `history/infrastructure/sqlite-session-repository.ts`;
 * fake: `test/fakes/in-memory-session-repository.ts`; both pass
 * `test/contracts/history/session-repository.contract.ts` (round trip equal; one log changes at a
 * time; deleting a session deletes its logs). Never throws or rejects.
 */
export interface SessionRepository {
  /** Inserts the session and its logs in one transaction; a second save of the same id is a no-op. */
  save(record: SessionRecord): Promise<Result<void, HistoryStorageError>>;
  /** The full record, or `null`. */
  get(id: SessionId): Promise<Result<SessionRecord | null, HistoryStorageError>>;
  /** Summaries, newest first (`startedAt` desc, then `id`), keyset-paged. */
  list(request: SessionPageRequest): Promise<Result<SessionPage, HistoryStorageError>>;
  /** Replaces the completed log at `log.origin.stepIndex` of the session. */
  replaceSetLog(
    id: SessionId,
    log: CompletedSetLog,
  ): Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;
  /** Removes one log; the session stays even when it was the last one (Q3). */
  deleteSetLog(
    id: SessionId,
    stepIndex: number,
  ): Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;
  /** Removes the session and all its logs. */
  delete(id: SessionId): Promise<Result<void, HistoryStorageError | SessionNotFoundError>>;
  /** The newest session of the routine, or `null` (prefill, Q7). */
  latestOfRoutine(routineId: RoutineId): Promise<Result<SessionRecord | null, HistoryStorageError>>;
  /**
   * For each exercise, the completed logs of the newest session that contains it (prefill
   * fallback, Q7).
   */
  latestLogsOf(
    exerciseIds: readonly ExerciseId[],
  ): Promise<Result<readonly CompletedSetLog[], HistoryStorageError>>;
}

export const SessionRepositoryToken = createToken<SessionRepository>('history.SessionRepository');
