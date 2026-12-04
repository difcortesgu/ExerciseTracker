import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { Result } from '@shared/domain/result';

import type { UnitPreferences } from '../domain/unit-preferences';

import { logged } from './settings-use-case-support';
import type { SettingsStorageError, UnitPreferencesStore } from './unit-preferences-store';

/**
 * Use case: store the preferred units chosen in Settings → Units (S2-14). Never rejects; failures
 * are logged.
 *
 * Phase 2 (core-dev): `createSetUnitPreferences(deps: { store: UnitPreferencesStore; logger: Logger
 * }): SetUnitPreferences`.
 */
export type SetUnitPreferences = (
  preferences: UnitPreferences,
) => Promise<Result<void, SettingsStorageError>>;

export const SetUnitPreferencesToken = createToken<SetUnitPreferences>(
  'settings.SetUnitPreferences',
);

export interface SetUnitPreferencesDependencies {
  readonly store: UnitPreferencesStore;
  readonly logger: Logger;
}

export function createSetUnitPreferences(deps: SetUnitPreferencesDependencies): SetUnitPreferences {
  return async (preferences) =>
    logged(
      deps.logger,
      'The preferred units could not be saved.',
      await deps.store.save(preferences),
    );
}
