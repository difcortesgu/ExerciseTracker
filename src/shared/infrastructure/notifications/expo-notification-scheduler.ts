import * as Notifications from 'expo-notifications';

import type { Clock } from '@shared/application/clock';
import {
  notificationFailed,
  type LocalNotification,
  type NotificationError,
  type NotificationScheduler,
} from '@shared/application/notification-scheduler';
import { err, ok, type Result } from '@shared/domain/result';

import { WORKOUT_CUES_CHANNEL_ID, type ExpoNotificationChannel } from './expo-notification-channel';

type Outcome = Promise<Result<void, NotificationError>>;

async function native(operation: 'schedule' | 'cancel', run: () => Promise<unknown>): Outcome {
  try {
    await run();
    return ok(undefined);
  } catch (error: unknown) {
    return err(notificationFailed(operation, error));
  }
}

/**
 * **Adapter** (S4-12, ADR-007 §5): `NotificationScheduler` on expo-notifications. Local
 * notifications with date triggers at the exact instants, on the high-importance channel with
 * sound and vibration, scheduled in parallel once the channel exists; `cancelAll` cancels the pending ones and dismisses the delivered ones (the
 * app has no others). Local notifications work in Expo Go on Android (only remote push was
 * removed). Never throws.
 */
export class ExpoNotificationScheduler implements NotificationScheduler {
  constructor(
    private readonly clock: Clock,
    private readonly channel: ExpoNotificationChannel,
  ) {}

  schedule(notifications: readonly LocalNotification[]): Outcome {
    const now = this.clock.now();
    return native('schedule', async () => {
      await this.channel.ensure();
      // All at once (R5): the triggers are absolute, so order does not matter, and a sequential
      // loop may be cut short when Android suspends JS while the app goes to the background.
      await Promise.all(
        notifications
          .filter(({ at }) => at > now)
          .map((notification) =>
            Notifications.scheduleNotificationAsync({
              content: { title: notification.title, body: notification.body, sound: true },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: notification.at,
                channelId: WORKOUT_CUES_CHANNEL_ID,
              },
            }),
          ),
      );
    });
  }

  cancelAll(): Outcome {
    return native('cancel', async () => {
      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.dismissAllNotificationsAsync();
    });
  }
}
