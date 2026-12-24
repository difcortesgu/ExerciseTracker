import { sql } from 'drizzle-orm';

import { SqliteSessionRepository } from '@modules/history/infrastructure/sqlite-session-repository';
import { SqliteJournalStore } from '@modules/workout/infrastructure/sqlite-journal-store';
import { SqliteRoutineStore } from '@modules/routines/infrastructure/sqlite-routine-store';
import { SqliteLockScreenCuesStore } from '@modules/settings/infrastructure/sqlite-lock-screen-cues-store';
import { SqliteUnitPreferencesStore } from '@modules/settings/infrastructure/sqlite-unit-preferences-store';
import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';

import { createTestDatabase } from './sqlite-test-database';
import { unwrap } from './unwrap';

/** A store over a fresh, migrated `:memory:` database, with the database for raw checks. */
export interface SqliteStoreFixture<Store> {
  readonly store: Store;
  readonly database: SqliteDatabase;
  /** Closes the connection: every later query throws, as on a disk failure. */
  readonly close: () => void;
}

async function migratedDatabase() {
  const testDatabase = createTestDatabase();
  unwrap(
    await new SqliteDatabaseMigrator({
      openDatabase: () => testDatabase.database,
      migrations: APP_MIGRATIONS,
    }).migrate(),
  );
  return testDatabase;
}

/** `SqliteRoutineStore` over the production schema (S2-10). */
export async function createSqliteRoutineStore(): Promise<SqliteStoreFixture<SqliteRoutineStore>> {
  const { database, close } = await migratedDatabase();
  return { store: new SqliteRoutineStore(database), database, close };
}

/** `SqliteUnitPreferencesStore` over the production schema (S2-14). */
export async function createSqliteUnitPreferencesStore(): Promise<
  SqliteStoreFixture<SqliteUnitPreferencesStore>
> {
  const { database, close } = await migratedDatabase();
  return { store: new SqliteUnitPreferencesStore(database), database, close };
}

/** `SqliteSessionRepository` over the production schema (S4-07). */
export async function createSqliteSessionRepository(): Promise<
  SqliteStoreFixture<SqliteSessionRepository>
> {
  const { database, close } = await migratedDatabase();
  return { store: new SqliteSessionRepository(database), database, close };
}

/** `SqliteJournalStore` over the production schema (S4-09). */
export async function createSqliteJournalStore(): Promise<SqliteStoreFixture<SqliteJournalStore>> {
  const { database, close } = await migratedDatabase();
  return { store: new SqliteJournalStore(database), database, close };
}

/** `SqliteLockScreenCuesStore` over the production schema (S4-13b). */
export async function createSqliteLockScreenCuesStore(): Promise<
  SqliteStoreFixture<SqliteLockScreenCuesStore>
> {
  const { database, close } = await migratedDatabase();
  return { store: new SqliteLockScreenCuesStore(database), database, close };
}

/** Runs raw SQL against a fixture's database (corrupt rows for mapper failure tests). */
export function runRawSql(database: SqliteDatabase, statement: string): void {
  database.run(sql.raw(statement));
}
