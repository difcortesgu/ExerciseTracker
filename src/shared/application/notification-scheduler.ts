import { describeCause } from '@shared/domain/describe-cause';
import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import { createToken } from './di/token';

/** One local notification at a wall-clock instant (ADR-002 §5, ADR-007 §5). Plain text only. */
export interface LocalNotification {
  readonly at: Instant;
  readonly title: string;
  readonly body: string;
}

/** A native notification call failed; `details.operation`: `schedule` | `cancel`, `details.cause`. */
export type NotificationError = DomainError<'shared.notificationFailed'>;

/**
 * Port: schedules local notifications with sound and vibration (ADR-007 §5). Generic (no workout
 * terms) and in the shared kernel because its expo-notifications adapter shares the notification
 * channel with the `NotificationPermission` adapter (Android 13+ needs the channel before the
 * permission prompt). Adapter: `shared/infrastructure/notifications/expo-notification-scheduler.ts`
 * (S4-12); fake: `test/fakes/fake-notification-scheduler.ts`; both pass
 * `test/contracts/notification-scheduler.contract.ts`.
 *
 * Contract: never throws or rejects; a native failure is `err(shared.notificationFailed)`.
 * Notifications whose instant is not in the future are not scheduled (no error).
 */
export interface NotificationScheduler {
  /** Adds the notifications (in addition to any already scheduled). */
  schedule(notifications: readonly LocalNotification[]): Promise<Result<void, NotificationError>>;
  /** Cancels every pending notification of the app and dismisses the delivered ones. */
  cancelAll(): Promise<Result<void, NotificationError>>;
}

export const notificationFailed = (
  operation: 'schedule' | 'cancel',
  cause: unknown,
): NotificationError =>
  domainError('shared.notificationFailed', 'The lock-screen notifications could not be updated.', {
    operation,
    cause: describeCause(cause),
  });

export const NotificationSchedulerToken = createToken<NotificationScheduler>(
  'shared.NotificationScheduler',
);
