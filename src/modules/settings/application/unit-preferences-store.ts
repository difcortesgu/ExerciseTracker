import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { Result } from '@shared/domain/result';

import type { UnitPreferences } from '../domain/unit-preferences';

/**
 * Port: where the units preference is kept (S2-14). The SQLite adapter stores it in the settings
 * key-value table (`settings`, key `units`, JSON value, ADR-005 §T5); the in-memory fake and the
 * adapter pass `test/contracts/settings/unit-preferences-store.contract.ts`.
 *
 * Contract: never throws or rejects; a storage failure or an unreadable stored value is
 * `err(settings.storageFailed)` with `details.cause`.
 */
export type SettingsStorageError = DomainError<'settings.storageFailed'>;

export interface UnitPreferencesStore {
  /** The stored preference, or `null` when none was ever saved. */
  load(): Promise<Result<UnitPreferences | null, SettingsStorageError>>;
  /** Replaces the stored preference. */
  save(preferences: UnitPreferences): Promise<Result<void, SettingsStorageError>>;
}

export const UnitPreferencesStoreToken = createToken<UnitPreferencesStore>(
  'settings.UnitPreferencesStore',
);
