import type { GetLockScreenCues } from '@modules/settings/application/get-lock-screen-cues';
import type { SetLockScreenCues } from '@modules/settings/application/set-lock-screen-cues';
import type { LockScreenCuesState } from '@modules/settings/domain/lock-screen-cues';
import type { NotificationPermissionState } from '@shared/domain/notification-permission';
import { ok } from '@shared/domain/result';

/**
 * Fake of the Lock-screen cues use cases for screen tests (S4-13b): the effective state in memory
 * (off, permission `denied` = not asked yet, on a fresh install). Turning on answers what the
 * arranged system dialog answers; turning off keeps the permission. Calls are recorded.
 */
export class FakeLockScreenCues {
  private current: LockScreenCuesState;
  private dialogAnswer: NotificationPermissionState = 'granted';
  /** The `on` argument of every `setLockScreenCues` call, in order. */
  readonly requests: boolean[] = [];

  constructor(initial: LockScreenCuesState = { on: false, stored: false, permission: 'denied' }) {
    this.current = initial;
  }

  /** What the system dialog will answer when the user turns the setting on. */
  answerDialogWith(permission: NotificationPermissionState): void {
    this.dialogAnswer = permission;
  }

  readonly getLockScreenCues: GetLockScreenCues = () => Promise.resolve(ok(this.current));

  readonly setLockScreenCues: SetLockScreenCues = (on) => {
    this.requests.push(on);
    this.current = on
      ? {
          on: this.dialogAnswer === 'granted',
          stored: this.dialogAnswer === 'granted',
          permission: this.dialogAnswer,
        }
      : { on: false, stored: false, permission: this.current.permission };
    return Promise.resolve(ok(this.current));
  };
}
