import { GetLockScreenCuesToken } from '@modules/settings/application/get-lock-screen-cues';
import { LockScreenCuesStoreToken } from '@modules/settings/application/lock-screen-cues-store';
import { SetLockScreenCuesToken } from '@modules/settings/application/set-lock-screen-cues';
import { SqliteLockScreenCuesStore } from '@modules/settings/infrastructure/sqlite-lock-screen-cues-store';
import { NotificationPermissionToken } from '@shared/application/notification-permission';
import { FakeNotificationPermission } from '@test/fakes/fake-notification-permission';
import { GetUnitPreferencesToken } from '@modules/settings/application/get-unit-preferences';
import { SetUnitPreferencesToken } from '@modules/settings/application/set-unit-preferences';
import { UnitPreferencesStoreToken } from '@modules/settings/application/unit-preferences-store';
import { LoggerToken } from '@shared/application/logger';
import { APP_MIGRATIONS } from '@shared/infrastructure/db/app-migrations';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { SqliteDatabaseMigrator } from '@shared/infrastructure/db/sqlite-database-migrator';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { createTestDatabase, type TestDatabase } from '@test/support/sqlite-test-database';
import { unwrap } from '@test/support/unwrap';

import { createContainer, type Container } from './container';
import { registerSettings } from './settings-registrations';

let testDatabase: TestDatabase;
let permission: FakeNotificationPermission;

/** The shared ports the settings wiring depends on, with an in-memory app database. */
function createSettingsContainer(): Container {
  return registerSettings(
    createContainer()
      .register(LoggerToken, () => new RecordingLogger())
      .register(SqliteDatabaseToken, () => testDatabase.database)
      .register(NotificationPermissionToken, () => permission),
  );
}

beforeEach(async () => {
  permission = new FakeNotificationPermission();
  testDatabase = createTestDatabase();
  unwrap(
    await new SqliteDatabaseMigrator({
      openDatabase: () => testDatabase.database,
      migrations: APP_MIGRATIONS,
    }).migrate(),
  );
});

afterEach(() => {
  testDatabase.close();
});

describe('registerSettings', () => {
  it('reads the default units before anything is saved', async () => {
    const getUnits = createSettingsContainer().resolve(GetUnitPreferencesToken);

    expect(await getUnits()).toEqual({ ok: true, value: { weight: 'kg', distance: 'metric' } });
  });

  it('keeps the chosen units in the app database, across containers (restarts)', async () => {
    unwrap(
      await createSettingsContainer().resolve(SetUnitPreferencesToken)({
        weight: 'lb',
        distance: 'imperial',
      }),
    );

    const reloaded = await createSettingsContainer().resolve(UnitPreferencesStoreToken).load();

    expect(reloaded).toEqual({ ok: true, value: { weight: 'lb', distance: 'imperial' } });
  });

  it('keeps lock-screen cues off until turned on and granted, across containers (S4-13b)', async () => {
    expect(unwrap(await createSettingsContainer().resolve(GetLockScreenCuesToken)())).toMatchObject(
      {
        on: false,
      },
    );

    unwrap(await createSettingsContainer().resolve(SetLockScreenCuesToken)(true));

    expect(unwrap(await createSettingsContainer().resolve(GetLockScreenCuesToken)())).toEqual({
      on: true,
      stored: true,
      permission: 'granted',
    });
    expect(createSettingsContainer().resolve(LockScreenCuesStoreToken)).toBeInstanceOf(
      SqliteLockScreenCuesStore,
    );
  });
});
