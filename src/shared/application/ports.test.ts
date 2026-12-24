import { AppLifecycleToken } from './app-lifecycle';
import { ClockToken } from './clock';
import { DatabaseMigratorToken } from './database-migrator';
import { IdGeneratorToken } from './id-generator';
import { InstalledAppInfoToken } from './installed-app-info';
import { LoggerToken } from './logger';
import { NotificationPermissionToken } from './notification-permission';
import { NotificationSchedulerToken } from './notification-scheduler';

describe('shared port tokens', () => {
  it.each([
    [ClockToken, 'shared.Clock'],
    [IdGeneratorToken, 'shared.IdGenerator'],
    [LoggerToken, 'shared.Logger'],
    [DatabaseMigratorToken, 'shared.DatabaseMigrator'],
    [InstalledAppInfoToken, 'shared.InstalledAppInfo'],
    [AppLifecycleToken, 'shared.AppLifecycle'],
    [NotificationSchedulerToken, 'shared.NotificationScheduler'],
    [NotificationPermissionToken, 'shared.NotificationPermission'],
  ])('names its token after the port (%#)', (token, description) => {
    expect(token.description).toBe(description);
  });

  it('gives every port its own token', () => {
    const keys = [
      ClockToken,
      IdGeneratorToken,
      LoggerToken,
      DatabaseMigratorToken,
      InstalledAppInfoToken,
      AppLifecycleToken,
      NotificationSchedulerToken,
      NotificationPermissionToken,
    ].map((token) => token.key);

    expect(new Set(keys).size).toBe(keys.length);
  });
});
