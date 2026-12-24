import { sql } from 'drizzle-orm';

import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';
import {
  createSprintThreeDatabase,
  SPRINT_THREE_VERSION,
  type SprintThreeDatabase,
} from '@test/support/sprint-three-database';
import { createTestDatabase } from '@test/support/sqlite-test-database';
import { unwrap } from '@test/support/unwrap';

const HISTORY_MIGRATION = '0002_create_history';
const HISTORY_TABLES = ['sessions', 'session_set_logs'];

const tableNames = (database: SqliteDatabase): readonly string[] =>
  database
    .all<{ readonly name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table'`)
    .map(({ name }) => name);

const migrateToLatest = (database: SqliteDatabase) =>
  new SqliteDatabaseMigrator({
    openDatabase: () => database,
    migrations: APP_MIGRATIONS,
  }).migrate();

describe('migration 0002: history tables (S4-07, ADR-007 §1)', () => {
  let sprintThree: SprintThreeDatabase;

  beforeEach(async () => {
    sprintThree = await createSprintThreeDatabase();
  });

  afterEach(() => {
    sprintThree.close();
  });

  it('is the generated migration right after the Sprint 2-3 one', () => {
    expect(APP_MIGRATIONS[SPRINT_THREE_VERSION]?.name).toBe(HISTORY_MIGRATION);
  });

  it('creates both tables on an empty database', async () => {
    const { database, close } = createTestDatabase();

    unwrap(await migrateToLatest(database));

    expect(tableNames(database)).toEqual(expect.arrayContaining(HISTORY_TABLES));
    close();
  });

  it('upgrades a Sprint 3 database and keeps its exercises, routines and settings', async () => {
    const report = unwrap(await migrateToLatest(sprintThree.database));

    expect(report.fromVersion).toBe(SPRINT_THREE_VERSION);
    expect(report.applied[0]).toBe(HISTORY_MIGRATION);
    expect(tableNames(sprintThree.database)).toEqual(expect.arrayContaining(HISTORY_TABLES));
    expect(await sprintThree.readExercises()).toEqual(sprintThree.exercises);
    expect(await sprintThree.readRoutines()).toEqual(sprintThree.routines);
    expect(await sprintThree.readUnits()).toEqual(sprintThree.units);
  });
});
