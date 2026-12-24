import { sql } from 'drizzle-orm';

import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';
import { createSprintOneDatabase, type SprintOneDatabase } from '@test/support/sprint-one-database';
import { unwrap, unwrapErr } from '@test/support/unwrap';

const ROUTINES_MIGRATION = '0001_create_routines_and_settings';

const tableNames = (database: SqliteDatabase): readonly string[] =>
  database
    .all<{ readonly name: string }>(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`,
    )
    .map(({ name }) => name);

const migrateToLatest = (database: SqliteDatabase) =>
  new SqliteDatabaseMigrator({
    openDatabase: () => database,
    migrations: APP_MIGRATIONS,
  }).migrate();

describe('migration 0001: routines and settings tables (S2-10, S2-14)', () => {
  let sprintOne: SprintOneDatabase;

  beforeEach(async () => {
    sprintOne = await createSprintOneDatabase();
  });

  afterEach(() => {
    sprintOne.close();
  });

  it('is the generated migration right after the Sprint 1 one', () => {
    expect(APP_MIGRATIONS.map(({ name }) => name).slice(0, 2)).toEqual([
      '0000_create_exercises',
      ROUTINES_MIGRATION,
    ]);
  });

  it('upgrades a Sprint 1 database, adding the tables and leaving every exercise unchanged', async () => {
    const report = unwrap(await migrateToLatest(sprintOne.database));

    expect(report.fromVersion).toBe(1);
    expect(report.applied[0]).toBe(ROUTINES_MIGRATION);
    expect(tableNames(sprintOne.database)).toEqual(
      expect.arrayContaining(['routines', 'settings', 'exercises']),
    );
    expect(await sprintOne.readExercises()).toEqual(sprintOne.exercises);
  });

  it('applies in one transaction: a failing statement leaves the Sprint 1 database as it was', async () => {
    sprintOne.database.run(sql`CREATE TABLE settings (anything TEXT)`);

    const error = unwrapErr(await migrateToLatest(sprintOne.database));

    expect(error).toMatchObject({
      code: 'db.migrationFailed',
      details: { fromVersion: 1, reachedVersion: 1 },
    });
    expect(tableNames(sprintOne.database)).not.toContain('routines');
    expect(await sprintOne.readExercises()).toEqual(sprintOne.exercises);
  });
});
