import { sql } from 'drizzle-orm';

import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';
import {
  createSprintThreeDatabase,
  type SprintThreeDatabase,
} from '@test/support/sprint-three-database';
import { unwrap } from '@test/support/unwrap';

const JOURNAL_MIGRATION = '0003_create_workout_journal';

describe('migration 0003: workout journal tables (S4-09, ADR-007 §3)', () => {
  let sprintThree: SprintThreeDatabase;

  beforeEach(async () => {
    sprintThree = await createSprintThreeDatabase();
  });

  afterEach(() => {
    sprintThree.close();
  });

  it('is the generated migration right after the history one', () => {
    expect(APP_MIGRATIONS.map(({ name }) => name).slice(2, 4)).toEqual([
      '0002_create_history',
      JOURNAL_MIGRATION,
    ]);
  });

  it('adds the journal tables to a Sprint 3 database and keeps its data', async () => {
    const report = unwrap(
      await new SqliteDatabaseMigrator({
        openDatabase: () => sprintThree.database,
        migrations: APP_MIGRATIONS,
      }).migrate(),
    );

    expect(report.applied).toContain(JOURNAL_MIGRATION);
    expect(
      sprintThree.database
        .all<{ readonly name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table'`)
        .map(({ name }) => name),
    ).toEqual(expect.arrayContaining(['workout_journal', 'workout_journal_entries']));
    expect(await sprintThree.readRoutines()).toEqual(sprintThree.routines);
    expect(await sprintThree.readExercises()).toEqual(sprintThree.exercises);
  });
});
