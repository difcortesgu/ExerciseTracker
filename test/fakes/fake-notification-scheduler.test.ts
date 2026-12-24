import { describeNotificationSchedulerContract } from '@test/contracts/notification-scheduler.contract';
import { at } from '@test/support/workout-engine';

import { FakeClock } from './fake-clock';
import { FakeNotificationScheduler } from './fake-notification-scheduler';

describeNotificationSchedulerContract('FakeNotificationScheduler', () => {
  const scheduler = new FakeNotificationScheduler(new FakeClock());
  return { scheduler, pending: () => scheduler.pending };
});

describe('FakeNotificationScheduler', () => {
  const notification = { at: at(10), title: 'Go', body: '' };

  it('records every call in order', async () => {
    const scheduler = new FakeNotificationScheduler(new FakeClock());

    await scheduler.schedule([notification]);
    await scheduler.cancelAll();

    expect(scheduler.calls).toEqual(['schedule', 'cancelAll']);
  });

  it('answers shared.notificationFailed when arranged, and schedules nothing then', async () => {
    const scheduler = new FakeNotificationScheduler(new FakeClock());
    scheduler.failNext('schedule');

    expect(await scheduler.schedule([notification])).toMatchObject({
      ok: false,
      error: { code: 'shared.notificationFailed', details: { operation: 'schedule' } },
    });
    expect(scheduler.pending).toEqual([]);
  });

  it('can fail a cancel', async () => {
    const scheduler = new FakeNotificationScheduler(new FakeClock());
    scheduler.failNext('cancelAll');

    expect(await scheduler.cancelAll()).toMatchObject({ ok: false });
  });
});
