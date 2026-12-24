import type { LockScreenCuesStore } from '@modules/settings/application/lock-screen-cues-store';
import { settingsStorageFailed } from '@modules/settings/application/settings-storage-failure';
import type { SettingsStorageError } from '@modules/settings/application/unit-preferences-store';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * In-memory fake of `LockScreenCuesStore` (S4-13b); passes the same contract suite as the SQLite
 * adapter. Test helpers: an arranged choice and `failWith` / `recover`.
 */
export class InMemoryLockScreenCuesStore implements LockScreenCuesStore {
  private failure: unknown = null;

  constructor(private stored: boolean | null = null) {}

  failWith(cause: unknown): void {
    this.failure = cause;
  }

  recover(): void {
    this.failure = null;
  }

  load(): Promise<Result<boolean | null, SettingsStorageError>> {
    return this.run(() => this.stored);
  }

  save(on: boolean): Promise<Result<void, SettingsStorageError>> {
    return this.run(() => {
      this.stored = on;
    });
  }

  private run<T>(operation: () => T): Promise<Result<T, SettingsStorageError>> {
    return Promise.resolve(
      this.failure === null ? ok(operation()) : err(settingsStorageFailed(this.failure)),
    );
  }
}
