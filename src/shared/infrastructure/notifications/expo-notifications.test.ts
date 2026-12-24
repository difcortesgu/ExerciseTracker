import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { unwrap } from '@test/support/unwrap';
import { describeNotificationPermissionContract } from '@test/contracts/notification-permission.contract';
import { describeNotificationSchedulerContract } from '@test/contracts/notification-scheduler.contract';
import { FakeClock } from '@test/fakes/fake-clock';
import { flushPromises } from '@test/support/flush-promises';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { expoNotifications } from '@test/support/in-memory-expo-notifications';
import { at } from '@test/support/workout-engine';

import { ExpoNotificationChannel, WORKOUT_CUES_CHANNEL_ID } from './expo-notification-channel';
import { ExpoNotificationPermission } from './expo-notification-permission';
import { ExpoNotificationScheduler } from './expo-notification-scheduler';

jest.mock('expo-notifications', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-notifications')>(
    '@test/support/in-memory-expo-notifications',
  ),
);

beforeEach(() => {
  expoNotifications.reset();
});

function anAdapterPair() {
  const channel = new ExpoNotificationChannel();
  const logger = new RecordingLogger();
  return {
    logger,
    scheduler: new ExpoNotificationScheduler(new FakeClock(), channel),
    permission: new ExpoNotificationPermission(channel, logger),
  };
}

describeNotificationSchedulerContract('ExpoNotificationScheduler', () => ({
  scheduler: anAdapterPair().scheduler,
  pending: () =>
    expoNotifications.requests.map(({ content, trigger }) => ({
      at: unwrap(instantFromEpochMilliseconds(trigger.date)),
      title: content.title,
      body: content.body,
    })),
}));

describeNotificationPermissionContract(
  'ExpoNotificationPermission',
  () => anAdapterPair().permission,
);

const notification = { at: at(60), title: 'Rest · 60 s', body: 'Next: Squats' };

describe('ExpoNotificationScheduler (S4-12)', () => {
  it('creates the high-importance channel once, with the default sound and vibration', async () => {
    const { scheduler } = anAdapterPair();

    await scheduler.schedule([notification]);
    await scheduler.schedule([notification]);

    expect(
      expoNotifications.calls.filter((call) => call === 'setNotificationChannelAsync'),
    ).toHaveLength(1);
    expect(expoNotifications.channels.get(WORKOUT_CUES_CHANNEL_ID)).toMatchObject({
      importance: 6,
      enableVibrate: true,
    });
    // Android reads a channel `sound` string as a custom raw resource name, so 'default' is a
    // missing file; leaving the key out is what selects the system default sound.
    expect(expoNotifications.channels.get(WORKOUT_CUES_CHANNEL_ID)).not.toHaveProperty('sound');
  });

  it('schedules at the exact instant on that channel, with sound', async () => {
    await anAdapterPair().scheduler.schedule([notification]);

    expect(expoNotifications.requests).toEqual([
      {
        content: { title: 'Rest · 60 s', body: 'Next: Squats', sound: true },
        trigger: { type: 'date', date: at(60), channelId: WORKOUT_CUES_CHANNEL_ID },
      },
    ]);
  });

  it('issues every schedule call at once after the one channel set-up, so none waits on another (R5)', async () => {
    const release = expoNotifications.holdSchedules();
    let settled = false;
    const scheduling = anAdapterPair()
      .scheduler.schedule([
        notification,
        { ...notification, at: at(90) },
        { ...notification, at: at(120) },
      ])
      .then((result) => {
        settled = true;
        return result;
      });
    await flushPromises();

    expect(expoNotifications.calls).toEqual([
      'setNotificationChannelAsync',
      'scheduleNotificationAsync',
      'scheduleNotificationAsync',
      'scheduleNotificationAsync',
    ]);
    expect(settled).toBe(false);
    release();
    expect(await scheduling).toEqual({ ok: true, value: undefined });
  });

  it('dismisses delivered notifications when cancelling', async () => {
    expoNotifications.deliver();

    await anAdapterPair().scheduler.cancelAll();

    expect(expoNotifications.delivered).toBe(0);
  });

  it.each([
    ['setNotificationChannelAsync', 'schedule'],
    ['scheduleNotificationAsync', 'schedule'],
  ] as const)('answers an error, never throws, when %s fails', async (method, operation) => {
    expoNotifications.failNext(method);

    expect(await anAdapterPair().scheduler.schedule([notification])).toMatchObject({
      ok: false,
      error: { code: 'shared.notificationFailed', details: { operation } },
    });
  });

  it('creates the channel again after a failed attempt', async () => {
    const { scheduler } = anAdapterPair();
    expoNotifications.failNext('setNotificationChannelAsync');
    await scheduler.schedule([notification]);

    expect(await scheduler.schedule([notification])).toEqual({ ok: true, value: undefined });
  });

  it('answers an error when cancelling fails', async () => {
    expoNotifications.failNext('cancelAllScheduledNotificationsAsync');

    expect(await anAdapterPair().scheduler.cancelAll()).toMatchObject({
      ok: false,
      error: { details: { operation: 'cancel' } },
    });
  });
});

describe('ExpoNotificationPermission (S4-12, Q4)', () => {
  it('reads "not asked yet" as denied without prompting', async () => {
    const { permission } = anAdapterPair();

    expect(await permission.status()).toBe('denied');
    expect(expoNotifications.calls).toEqual(['getPermissionsAsync']);
  });

  it('creates the channel before asking (Android 13+ dialog), then answers granted', async () => {
    expect(await anAdapterPair().permission.request()).toBe('granted');
    expect(expoNotifications.calls).toEqual([
      'setNotificationChannelAsync',
      'requestPermissionsAsync',
    ]);
  });

  it('answers denied when the user denies', async () => {
    expoNotifications.answerDialogWith('denied');

    expect(await anAdapterPair().permission.request()).toBe('denied');
  });

  it('answers blocked when Android will not ask again', async () => {
    expoNotifications.setPermission('denied', false);

    const { permission } = anAdapterPair();

    expect(await permission.status()).toBe('blocked');
    expect(await permission.request()).toBe('blocked');
  });

  it.each(['getPermissionsAsync', 'requestPermissionsAsync'] as const)(
    'reads a native failure of %s as denied, logged, never throwing',
    async (method) => {
      const { permission, logger } = anAdapterPair();
      expoNotifications.failNext(method);

      const state =
        method === 'getPermissionsAsync' ? await permission.status() : await permission.request();

      expect(state).toBe('denied');
      expect(logger.entriesAt('warn')).toHaveLength(1);
    },
  );
});
