import type {
  LocalNotification,
  NotificationScheduler,
} from '@shared/application/notification-scheduler';

import { at } from '../support/workout-engine';

import { defineContract } from './contract-harness';

/**
 * What the contract needs besides the port: what is pending now (read from the fake or from the
 * mocked native module). The subject's clock reads T0 (`at(0)`).
 */
export interface NotificationSchedulerFixture {
  readonly scheduler: NotificationScheduler;
  pending(): readonly LocalNotification[];
}

const REST = { at: at(60), title: 'Rest · 60 s', body: 'Next: Squats' };
const GO = { at: at(120), title: 'Go: Squats', body: '12 reps, then tap Done when finished' };

/**
 * Contract of `NotificationScheduler` (S4-12, ADR-007 §5): `FakeNotificationScheduler` and
 * `ExpoNotificationScheduler` (native module mocked at its boundary) are interchangeable.
 */
export const describeNotificationSchedulerContract = defineContract<NotificationSchedulerFixture>(
  'NotificationScheduler',
  (fixture) => {
    it('schedules each notification at its instant with its text', async () => {
      expect(await fixture().scheduler.schedule([REST, GO])).toEqual({
        ok: true,
        value: undefined,
      });

      expect(fixture().pending()).toEqual([REST, GO]);
    });

    it('adds to what is already scheduled', async () => {
      await fixture().scheduler.schedule([REST]);
      await fixture().scheduler.schedule([GO]);

      expect(fixture().pending()).toEqual([REST, GO]);
    });

    it('skips notifications that are not in the future', async () => {
      await fixture().scheduler.schedule([{ ...REST, at: at(0) }, GO]);

      expect(fixture().pending()).toEqual([GO]);
    });

    it('cancels everything; cancelling again is harmless', async () => {
      await fixture().scheduler.schedule([REST, GO]);

      expect(await fixture().scheduler.cancelAll()).toEqual({ ok: true, value: undefined });
      expect(await fixture().scheduler.cancelAll()).toEqual({ ok: true, value: undefined });
      expect(fixture().pending()).toEqual([]);
    });
  },
);
