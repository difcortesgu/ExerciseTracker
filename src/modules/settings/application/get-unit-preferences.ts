import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { map, type Result } from '@shared/domain/result';

import { DEFAULT_UNITS, type UnitPreferences } from '../domain/unit-preferences';

import { logged } from './settings-use-case-support';
import type { SettingsStorageError, UnitPreferencesStore } from './unit-preferences-store';

/**
 * Use case (public API for every module, S2-14, T5): the preferred units; `DEFAULT_UNITS` when
 * nothing was saved. Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createGetUnitPreferences(deps: { store: UnitPreferencesStore; logger: Logger
 * }): GetUnitPreferences`.
 */
export type GetUnitPreferences = () => Promise<Result<UnitPreferences, SettingsStorageError>>;

export const GetUnitPreferencesToken = createToken<GetUnitPreferences>(
  'settings.GetUnitPreferences',
);

export interface GetUnitPreferencesDependencies {
  readonly store: UnitPreferencesStore;
  readonly logger: Logger;
}

export function createGetUnitPreferences(deps: GetUnitPreferencesDependencies): GetUnitPreferences {
  return async () =>
    logged(
      deps.logger,
      'The preferred units could not be read.',
      map(await deps.store.load(), (saved) => saved ?? DEFAULT_UNITS),
    );
}
