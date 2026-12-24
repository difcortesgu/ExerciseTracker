import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { SettingsStorageError } from './unit-preferences-store';

/**
 * Port (S4-13b): the stored Lock-screen cues choice, in the settings key-value table (key
 * `lockScreenCues`, JSON boolean; ADR-005 §T5, so no schema migration). The SQLite adapter and the
 * in-memory fake pass `test/contracts/settings/lock-screen-cues-store.contract.ts`.
 *
 * Contract: never throws or rejects; a storage failure or an unreadable value is
 * `err(settings.storageFailed)` with `details.cause`.
 */
export interface LockScreenCuesStore {
  /** The stored choice, or `null` when never saved (reads as off). */
  load(): Promise<Result<boolean | null, SettingsStorageError>>;
  save(on: boolean): Promise<Result<void, SettingsStorageError>>;
}

export const LockScreenCuesStoreToken = createToken<LockScreenCuesStore>(
  'settings.LockScreenCuesStore',
);
