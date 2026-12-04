import {
  createGetUnitPreferences,
  GetUnitPreferencesToken,
} from '@modules/settings/application/get-unit-preferences';
import {
  createSetUnitPreferences,
  SetUnitPreferencesToken,
} from '@modules/settings/application/set-unit-preferences';
import { UnitPreferencesStoreToken } from '@modules/settings/application/unit-preferences-store';
import { SqliteUnitPreferencesStore } from '@modules/settings/infrastructure/sqlite-unit-preferences-store';
import { LoggerToken } from '@shared/application/logger';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';

import type { Container, Resolver } from './container';

/**
 * Settings module wiring (Sprint 2, S2-14, ADR-005 §7), part of the composition root: the units
 * preference store on the SQLite `settings` table and its use cases. Expects `LoggerToken` and
 * `SqliteDatabaseToken` to be registered by the caller. Lazy singletons.
 */
export function registerSettings(container: Container): Container {
  const storeDependencies = (resolver: Resolver) => ({
    store: resolver.resolve(UnitPreferencesStoreToken),
    logger: resolver.resolve(LoggerToken),
  });
  return container
    .register(
      UnitPreferencesStoreToken,
      (resolver) => new SqliteUnitPreferencesStore(resolver.resolve(SqliteDatabaseToken)),
    )
    .register(GetUnitPreferencesToken, (resolver) =>
      createGetUnitPreferences(storeDependencies(resolver)),
    )
    .register(SetUnitPreferencesToken, (resolver) =>
      createSetUnitPreferences(storeDependencies(resolver)),
    );
}
