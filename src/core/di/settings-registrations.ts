import {
  createGetLockScreenCues,
  GetLockScreenCuesToken,
} from '@modules/settings/application/get-lock-screen-cues';
import { LockScreenCuesStoreToken } from '@modules/settings/application/lock-screen-cues-store';
import {
  createSetLockScreenCues,
  SetLockScreenCuesToken,
} from '@modules/settings/application/set-lock-screen-cues';
import { SqliteLockScreenCuesStore } from '@modules/settings/infrastructure/sqlite-lock-screen-cues-store';
import { NotificationPermissionToken } from '@shared/application/notification-permission';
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
 * preference store on the SQLite `settings` table and its use cases, and the Lock-screen cues
 * setting (S4-13b). Expects `LoggerToken`, `SqliteDatabaseToken` and `NotificationPermissionToken`
 * to be registered by the caller. Lazy singletons.
 */
export function registerSettings(container: Container): Container {
  const storeDependencies = (resolver: Resolver) => ({
    store: resolver.resolve(UnitPreferencesStoreToken),
    logger: resolver.resolve(LoggerToken),
  });
  const lockScreenCuesDependencies = (resolver: Resolver) => ({
    store: resolver.resolve(LockScreenCuesStoreToken),
    permission: resolver.resolve(NotificationPermissionToken),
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
    )
    .register(
      LockScreenCuesStoreToken,
      (resolver) => new SqliteLockScreenCuesStore(resolver.resolve(SqliteDatabaseToken)),
    )
    .register(GetLockScreenCuesToken, (resolver) =>
      createGetLockScreenCues(lockScreenCuesDependencies(resolver)),
    )
    .register(SetLockScreenCuesToken, (resolver) =>
      createSetLockScreenCues(lockScreenCuesDependencies(resolver)),
    );
}
