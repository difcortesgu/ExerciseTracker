import { GetExerciseReferencesToken } from '@modules/exercises/application/get-exercise-references';
import { DeleteSessionToken } from '@modules/history/application/delete-session';
import { DeleteSetLogToken } from '@modules/history/application/delete-set-log';
import { FindLastSessionLogsToken } from '@modules/history/application/find-last-session-logs';
import { GetSessionToken } from '@modules/history/application/get-session';
import { ListSessionsToken } from '@modules/history/application/list-sessions';
import { RecordSessionToken } from '@modules/history/application/record-session';
import { SessionChangesToken } from '@modules/history/application/session-changes';
import { SessionRepositoryToken } from '@modules/history/application/session-repository';
import { UpdateSetLogToken } from '@modules/history/application/update-set-log';
import { SqliteSessionRepository } from '@modules/history/infrastructure/sqlite-session-repository';
import { LastSessionLookupToken } from '@modules/workout/application/ports/last-session-lookup';
import { SessionRecorderToken } from '@modules/workout/application/ports/session-recorder';
import { LoggerToken } from '@shared/application/logger';
import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';
import { aSessionRecord } from '@test/builders/session-record.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { SQUAT_REFERENCE } from '@test/support/history-fixture';
import { createTestDatabase, type TestDatabase } from '@test/support/sqlite-test-database';
import { unwrap } from '@test/support/unwrap';

import { createContainer, type Container } from './container';
import { registerHistory } from './history-registrations';

let testDatabase: TestDatabase;

/** What the history wiring expects from the rest of the composition root. */
function createHistoryContainer(): Container {
  return registerHistory(
    createContainer()
      .register(LoggerToken, () => new RecordingLogger())
      .register(SqliteDatabaseToken, () => testDatabase.database)
      .register(
        GetExerciseReferencesToken,
        () => new FakeExerciseReferences([SQUAT_REFERENCE]).getExerciseReferences,
      ),
  );
}

beforeEach(async () => {
  testDatabase = createTestDatabase();
  unwrap(
    await new SqliteDatabaseMigrator({
      openDatabase: () => testDatabase.database,
      migrations: APP_MIGRATIONS,
    }).migrate(),
  );
});

afterEach(() => {
  testDatabase.close();
});

describe('registerHistory (S4-21)', () => {
  it('stores sessions in the app database', () => {
    expect(createHistoryContainer().resolve(SessionRepositoryToken)).toBeInstanceOf(
      SqliteSessionRepository,
    );
  });

  it('binds the workout ports to the history use cases (Dependency Inversion)', () => {
    const container = createHistoryContainer();

    expect(container.resolve(SessionRecorderToken)).toBe(container.resolve(RecordSessionToken));
    expect(container.resolve(LastSessionLookupToken)).toBe(
      container.resolve(FindLastSessionLogsToken),
    );
  });

  it('records a session through the workout port and announces it to the list', async () => {
    const container = createHistoryContainer();
    const announced = jest.fn();
    container.resolve(SessionChangesToken).subscribe(announced);
    const record = aSessionRecord();

    unwrap(await container.resolve(SessionRecorderToken)(record));

    const page = unwrap(await container.resolve(ListSessionsToken)(null));
    expect(page.items.map(({ id }) => id)).toEqual([record.id]);
    expect(announced).toHaveBeenCalledWith(expect.objectContaining({ change: 'recorded' }));
  });

  it('opens, edits and deletes a saved session', async () => {
    const container = createHistoryContainer();
    const record = aSessionRecord();
    unwrap(await container.resolve(RecordSessionToken)(record));

    const detail = unwrap(await container.resolve(GetSessionToken)(record.id));
    unwrap(
      await container.resolve(UpdateSetLogToken)({
        sessionId: record.id,
        stepIndex: 3,
        values: { reps: 8, weight: null, distance: null, rpe: null },
      }),
    );
    unwrap(await container.resolve(DeleteSetLogToken)(record.id, 5));
    unwrap(await container.resolve(DeleteSessionToken)(record.id));

    expect(detail.groups[0]?.exerciseName).toBe('Bodyweight Squat');
    expect(unwrap(await container.resolve(ListSessionsToken)(null)).items).toEqual([]);
  });
});
