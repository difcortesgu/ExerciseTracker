import * as Notifications from 'expo-notifications';

import type { Logger } from '@shared/application/logger';
import type { NotificationPermission } from '@shared/application/notification-permission';
import { describeCause } from '@shared/domain/describe-cause';
import type { NotificationPermissionState } from '@shared/domain/notification-permission';

import type { ExpoNotificationChannel } from './expo-notification-channel';

interface PermissionAnswer {
  readonly granted: boolean;
  readonly canAskAgain: boolean;
}

/** Android's answer as the app's explicit state; "not asked yet" is `denied`. */
const stateOf = ({ granted, canAskAgain }: PermissionAnswer): NotificationPermissionState => {
  if (granted) return 'granted';
  return canAskAgain ? 'denied' : 'blocked';
};

/**
 * **Adapter** (S4-12, ADR-007 §5): `NotificationPermission` on expo-notifications. `request()`
 * creates the shared channel first (Android 13+ shows the dialog only then). A native failure is
 * logged and reads as `denied`; never throws.
 */
export class ExpoNotificationPermission implements NotificationPermission {
  constructor(
    private readonly channel: ExpoNotificationChannel,
    private readonly logger: Logger,
  ) {}

  status(): Promise<NotificationPermissionState> {
    return this.read('read', () => Notifications.getPermissionsAsync());
  }

  request(): Promise<NotificationPermissionState> {
    return this.read('request', async () => {
      await this.channel.ensure();
      return Notifications.requestPermissionsAsync();
    });
  }

  private async read(
    what: 'read' | 'request',
    answer: () => Promise<PermissionAnswer>,
  ): Promise<NotificationPermissionState> {
    try {
      return stateOf(await answer());
    } catch (error: unknown) {
      this.logger.warn(
        `The notification permission could not be ${what === 'read' ? 'read' : 'requested'}.`,
        {
          cause: describeCause(error),
        },
      );
      return 'denied';
    }
  }
}
