import { sql } from 'drizzle-orm';

import { createSprintOneDatabase } from './sprint-one-database';

describe('createSprintOneDatabase', () => {
  it('is migrated to version 1 only and holds built-in, custom and archived exercises', async () => {
    const sprintOne = await createSprintOneDatabase();

    const versions = sprintOne.database.all<{ readonly version: number }>(
      sql`SELECT version FROM schema_migrations`,
    );

    expect(versions.map(({ version }) => version)).toEqual([1]);
    expect(await sprintOne.readExercises()).toEqual(sprintOne.exercises);
    expect(sprintOne.exercises.some(({ archived }) => archived)).toBe(true);
    sprintOne.close();
  });
});
