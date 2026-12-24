import type { Clock } from '@shared/application/clock';
import {
  notificationFailed,
  type LocalNotification,
  type NotificationError,
  type NotificationScheduler,
} from '@shared/application/notification-scheduler';
import { err, ok, type Result } from '@shared/domain/result';

type SchedulerMethod = 'schedule' | 'cancelAll';

/**
 * Fake of the `NotificationScheduler` port (S4-12): the pending notifications in memory (only
 * future ones, by its clock), every call recorded in order, `failNext(method)` for one failure.
 * Passes the contract suite shared with `ExpoNotificationScheduler`.
 */
export class FakeNotificationScheduler implements NotificationScheduler {
  private scheduled: readonly LocalNotification[] = Object.freeze([]);
  private recorded: readonly SchedulerMethod[] = Object.freeze([]);
  private readonly failures = new Set<SchedulerMethod>();

  constructor(private readonly clock: Clock) {}

  get pending(): readonly LocalNotification[] {
    return this.scheduled;
  }

  get calls(): readonly SchedulerMethod[] {
    return this.recorded;
  }

  failNext(method: SchedulerMethod): void {
    this.failures.add(method);
  }

  schedule(notifications: readonly LocalNotification[]): Promise<Result<void, NotificationError>> {
    return this.call('schedule', () => {
      const now = this.clock.now();
      this.scheduled = Object.freeze([
        ...this.scheduled,
        ...notifications.filter((notification) => notification.at > now),
      ]);
    });
  }

  cancelAll(): Promise<Result<void, NotificationError>> {
    return this.call('cancelAll', () => {
      this.scheduled = Object.freeze([]);
    });
  }

  private call(
    method: SchedulerMethod,
    effect: () => void,
  ): Promise<Result<void, NotificationError>> {
    this.recorded = Object.freeze([...this.recorded, method]);
    if (this.failures.delete(method)) {
      const operation = method === 'schedule' ? 'schedule' : 'cancel';
      return Promise.resolve(err(notificationFailed(operation, 'simulated failure')));
    }
    effect();
    return Promise.resolve(ok(undefined));
  }
}
