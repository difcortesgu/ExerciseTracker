import { settingsStorageFailed } from '@modules/settings/application/settings-storage-failure';
import type {
  SettingsStorageError,
  UnitPreferencesStore,
} from '@modules/settings/application/unit-preferences-store';
import type { UnitPreferences } from '@modules/settings/domain/unit-preferences';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * In-memory fake of `UnitPreferencesStore` (S2-14); passes the same contract suite as the SQLite
 * adapter. Test helpers: an arranged preference and `failWith` / `recover`.
 */
export class InMemoryUnitPreferencesStore implements UnitPreferencesStore {
  private failure: unknown = null;

  constructor(private preferences: UnitPreferences | null = null) {}

  failWith(cause: unknown): void {
    this.failure = cause;
  }

  recover(): void {
    this.failure = null;
  }

  load(): Promise<Result<UnitPreferences | null, SettingsStorageError>> {
    return this.run(() => this.preferences);
  }

  save(preferences: UnitPreferences): Promise<Result<void, SettingsStorageError>> {
    return this.run(() => {
      this.preferences = preferences;
    });
  }

  private run<T>(operation: () => T): Promise<Result<T, SettingsStorageError>> {
    return Promise.resolve(
      this.failure === null ? ok(operation()) : err(settingsStorageFailed(this.failure)),
    );
  }
}
