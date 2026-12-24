import type { NotificationPermissionState } from '@shared/domain/notification-permission';

/**
 * The Lock-screen cues setting as the app sees it (S4-13b, Q4, ADR-007 §5). Off by default.
 * `on` is the *effective* value: stored on **and** permission `granted`. `stored` is the user's
 * choice as saved: when it is on but `on` is false, the permission was revoked in Android settings
 * and the screen shows the hint; `permission` says which one (`denied`: may ask again; `blocked`:
 * only Android settings can enable it).
 */
export interface LockScreenCuesState {
  readonly on: boolean;
  readonly stored: boolean;
  readonly permission: NotificationPermissionState;
}

/** The one rule (S4-13b): `null` (never saved) reads as off. */
export function effectiveLockScreenCues(
  stored: boolean | null,
  permission: NotificationPermissionState,
): LockScreenCuesState {
  const chosen = stored === true;
  return Object.freeze({ on: chosen && permission === 'granted', stored: chosen, permission });
}
