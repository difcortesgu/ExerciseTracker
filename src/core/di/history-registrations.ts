import { GetExerciseReferencesToken } from '@modules/exercises/application/get-exercise-references';
import {
  createDeleteSession,
  DeleteSessionToken,
} from '@modules/history/application/delete-session';
import { createDeleteSetLog, DeleteSetLogToken } from '@modules/history/application/delete-set-log';
import {
  createFindLastSessionLogs,
  FindLastSessionLogsToken,
} from '@modules/history/application/find-last-session-logs';
import { createGetSession, GetSessionToken } from '@modules/history/application/get-session';
import { createListSessions, ListSessionsToken } from '@modules/history/application/list-sessions';
import {
  createRecordSession,
  RecordSessionToken,
} from '@modules/history/application/record-session';
import {
  createSessionChanges,
  SessionChangesToken,
} from '@modules/history/application/session-changes';
import { SessionRepositoryToken } from '@modules/history/application/session-repository';
import { createUpdateSetLog, UpdateSetLogToken } from '@modules/history/application/update-set-log';
import { SqliteSessionRepository } from '@modules/history/infrastructure/sqlite-session-repository';
import { LastSessionLookupToken } from '@modules/workout/application/ports/last-session-lookup';
import { SessionRecorderToken } from '@modules/workout/application/ports/session-recorder';
import { LoggerToken } from '@shared/application/logger';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';

import type { Container, Resolver } from './container';

/**
 * History module wiring (Sprint 4, ADR-007 §2), part of the composition root: the SQLite session
 * repository, the `SessionChanges` subject (one per container) and the use cases; workout's
 * consumer-side ports `SessionRecorder` / `LastSessionLookup` are bound to `RecordSession` /
 * `FindLastSessionLogs` here (Dependency Inversion, `tsc` checks they stay assignable). Expects
 * `LoggerToken`, `SqliteDatabaseToken` and the exercises `GetExerciseReferencesToken`. Lazy
 * singletons.
 */
export function registerHistory(container: Container): Container {
  const writes = (resolver: Resolver) => ({
    repository: resolver.resolve(SessionRepositoryToken),
    changes: resolver.resolve(SessionChangesToken),
    logger: resolver.resolve(LoggerToken),
  });
  const reads = (resolver: Resolver) => ({
    repository: resolver.resolve(SessionRepositoryToken),
    getExerciseReferences: resolver.resolve(GetExerciseReferencesToken),
    logger: resolver.resolve(LoggerToken),
  });
  return container
    .register(
      SessionRepositoryToken,
      (resolver) => new SqliteSessionRepository(resolver.resolve(SqliteDatabaseToken)),
    )
    .register(SessionChangesToken, (resolver) =>
      createSessionChanges(resolver.resolve(LoggerToken)),
    )
    .register(ListSessionsToken, (resolver) => createListSessions(writes(resolver)))
    .register(GetSessionToken, (resolver) => createGetSession(reads(resolver)))
    .register(UpdateSetLogToken, (resolver) =>
      createUpdateSetLog({ ...reads(resolver), changes: resolver.resolve(SessionChangesToken) }),
    )
    .register(DeleteSetLogToken, (resolver) => createDeleteSetLog(writes(resolver)))
    .register(DeleteSessionToken, (resolver) => createDeleteSession(writes(resolver)))
    .register(RecordSessionToken, (resolver) => createRecordSession(writes(resolver)))
    .register(FindLastSessionLogsToken, (resolver) => createFindLastSessionLogs(writes(resolver)))
    .register(SessionRecorderToken, (resolver) => resolver.resolve(RecordSessionToken))
    .register(LastSessionLookupToken, (resolver) => resolver.resolve(FindLastSessionLogsToken));
}
