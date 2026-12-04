import type { Exercise } from '@modules/exercises/domain/exercise';
import { SqliteBuiltInLibraryStore } from '@modules/exercises/infrastructure/sqlite-built-in-library-store';
import { SqliteExerciseReader } from '@modules/exercises/infrastructure/sqlite-exercise-reader';
import { SqliteExerciseWriter } from '@modules/exercises/infrastructure/sqlite-exercise-writer';
import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';

import {
  aBuiltInExercise,
  aCustomExercise,
  builtInVocabularyValues,
} from '../builders/exercise.builder';

import { createTestDatabase } from './sqlite-test-database';
import { unwrap } from './unwrap';

/** The last migration the Sprint 1 build shipped (`0000_create_exercises`). */
const SPRINT_ONE_VERSION = 1;

export interface SprintOneDatabase {
  readonly database: SqliteDatabase;
  readonly close: () => void;
  /** Every exercise written in the Sprint 1 state (built-in, custom, archived). */
  readonly exercises: readonly Exercise[];
  /** Reads every one of those exercises back by id (archived included). */
  readonly readExercises: () => Promise<readonly (Exercise | null)[]>;
}

/**
 * A fresh in-memory database in the state a Sprint 1 install leaves it (S2-10 migration test):
 * migrated to version 1 only, the library seeded, custom and archived exercises present, written
 * through the real exercises adapters.
 */
export async function createSprintOneDatabase(): Promise<SprintOneDatabase> {
  const { database, close } = createTestDatabase();
  const sprintOneMigrations = APP_MIGRATIONS.filter(({ version }) => version <= SPRINT_ONE_VERSION);
  unwrap(
    await new SqliteDatabaseMigrator({
      openDatabase: () => database,
      migrations: sprintOneMigrations,
    }).migrate(),
  );
  const builtIns = [
    aBuiltInExercise().named('Barbell Squat').build(),
    aBuiltInExercise().named('Push Up').build(),
  ];
  const customs = [
    aCustomExercise().withPhotos('a.jpg').build(),
    aCustomExercise().named('Old One').archived().build(),
  ];
  unwrap(
    await new SqliteBuiltInLibraryStore(database).applySeed({
      seedVersion: 1,
      insert: builtIns,
      update: [],
      archive: [],
      vocabulary: builtInVocabularyValues(),
    }),
  );
  const writer = new SqliteExerciseWriter(database);
  for (const custom of customs) unwrap(await writer.saveCustom(custom, []));
  const exercises = [...builtIns, ...customs];
  const reader = new SqliteExerciseReader(database);
  const readExercises = async () =>
    Promise.all(
      exercises.map(async ({ id }) => unwrap(await reader.findById(id, { includeArchived: true }))),
    );
  return { database, close, exercises, readExercises };
}
