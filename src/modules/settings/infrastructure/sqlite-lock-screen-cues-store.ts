import { eq } from 'drizzle-orm';

import { err, ok, type Result } from '@shared/domain/result';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { runStorageOperation } from '@shared/infrastructure/db/storage-operation';

import type { LockScreenCuesStore } from '../application/lock-screen-cues-store';
import { settingsStorageFailed } from '../application/settings-storage-failure';
import type { SettingsStorageError } from '../application/unit-preferences-store';

import { settings } from './settings.schema';

/** The key of the choice in the `settings` key-value table (ADR-005 §T5, ADR-007 §1). */
const LOCK_SCREEN_CUES_KEY = 'lockScreenCues';

type Stored<T> = Promise<Result<T, SettingsStorageError>>;

function decodeChoice(value: string): Result<boolean, string> {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'boolean' ? ok(parsed) : err('the stored choice is not a boolean');
  } catch {
    return err('the stored choice is not valid JSON');
  }
}

/**
 * Adapter: `LockScreenCuesStore` on the SQLite `settings` key-value table (S4-13b), key
 * `lockScreenCues`, JSON boolean; no migration (the table exists since Sprint 2). A driver
 * exception or an unreadable value is `settings.storageFailed`; the promise never rejects.
 */
export class SqliteLockScreenCuesStore implements LockScreenCuesStore {
  constructor(private readonly database: SqliteDatabase) {}

  load(): Stored<boolean | null> {
    return runStorageOperation(() => {
      const row = this.database
        .select()
        .from(settings)
        .where(eq(settings.key, LOCK_SCREEN_CUES_KEY))
        .get();
      return row === undefined ? ok(null) : decodeChoice(row.value);
    }, settingsStorageFailed);
  }

  save(on: boolean): Stored<void> {
    return runStorageOperation(() => {
      const row = { key: LOCK_SCREEN_CUES_KEY, value: JSON.stringify(on) };
      this.database
        .insert(settings)
        .values(row)
        .onConflictDoUpdate({ target: settings.key, set: row })
        .run();
      return ok(undefined);
    }, settingsStorageFailed);
  }
}
