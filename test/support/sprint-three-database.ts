import type { StoredRoutine } from '@modules/routines/application/routine-repository';
import { SqliteRoutineStore } from '@modules/routines/infrastructure/sqlite-routine-store';
import type { UnitPreferences } from '@modules/settings';
import { SqliteUnitPreferencesStore } from '@modules/settings/infrastructure/sqlite-unit-preferences-store';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';

import { aDemoRoutine } from '../builders/demo-routine';

import { createSprintOneDatabase, type SprintOneDatabase } from './sprint-one-database';
import { unwrap } from './unwrap';

/** The last migration the Sprint 2-3 builds shipped (`0001_create_routines_and_settings`). */
export const SPRINT_THREE_VERSION = 2;

const SAVED_AT = unwrap(instantFromEpochMilliseconds(1_767_225_600_000));
const SAVED_UNITS: UnitPreferences = { weight: 'lb', distance: 'imperial' };

export interface SprintThreeDatabase extends SprintOneDatabase {
  /** The routines and unit preferences written in the Sprint 3 state. */
  readonly routines: readonly StoredRoutine[];
  readonly units: UnitPreferences;
  readonly readRoutines: () => Promise<readonly StoredRoutine[]>;
  readonly readUnits: () => Promise<UnitPreferences | null>;
}

/**
 * A fresh in-memory database in the state a Sprint 2-3 install leaves it (S4-07 migration test):
 * the Sprint 1 data, migrated to version 2, plus the demo routine and saved unit preferences,
 * written through the real adapters.
 */
export async function createSprintThreeDatabase(): Promise<SprintThreeDatabase> {
  const sprintOne = await createSprintOneDatabase();
  const { database } = sprintOne;
  unwrap(
    await new SqliteDatabaseMigrator({
      openDatabase: () => database,
      migrations: APP_MIGRATIONS.filter(({ version }) => version <= SPRINT_THREE_VERSION),
    }).migrate(),
  );
  const routineStore = new SqliteRoutineStore(database);
  const unitStore = new SqliteUnitPreferencesStore(database);
  unwrap(await routineStore.save(aDemoRoutine(), SAVED_AT));
  unwrap(await unitStore.save(SAVED_UNITS));
  const readRoutines = async () => unwrap(await routineStore.list());
  const readUnits = async () => unwrap(await unitStore.load());
  return {
    ...sprintOne,
    routines: await readRoutines(),
    units: SAVED_UNITS,
    readRoutines,
    readUnits,
  };
}
