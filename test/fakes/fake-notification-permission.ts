import type { NotificationPermission } from '@shared/application/notification-permission';
import type { NotificationPermissionState } from '@shared/domain/notification-permission';

/**
 * Fake of the `NotificationPermission` port (S4-12): an arranged state (`denied` = not asked yet)
 * and what the system dialog answers on `request()` (granted by default); a `blocked` permission
 * shows no dialog. `revoke` plays the user changing it in Android settings. Counts requests.
 */
export class FakeNotificationPermission implements NotificationPermission {
  private requests = 0;

  constructor(
    private state: NotificationPermissionState = 'denied',
    private readonly dialogAnswer: NotificationPermissionState = 'granted',
  ) {}

  get requestCount(): number {
    return this.requests;
  }

  revoke(state: Exclude<NotificationPermissionState, 'granted'>): void {
    this.state = state;
  }

  status(): Promise<NotificationPermissionState> {
    return Promise.resolve(this.state);
  }

  request(): Promise<NotificationPermissionState> {
    this.requests += 1;
    if (this.state !== 'blocked') this.state = this.dialogAnswer;
    return Promise.resolve(this.state);
  }
}
