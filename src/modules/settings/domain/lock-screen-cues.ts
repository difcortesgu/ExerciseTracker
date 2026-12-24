import type { NotificationPermissionState } from '@shared/domain/notification-permission';

/**
 * The Lock-screen cues setting as the app sees it (S4-13b, Q4, ADR-007 §5). Off by default.
 * `on` is the *effective* value: stored on **and** permission `granted` (core-dev adds the rule
 * `effectiveLockScreenCues(stored, permission)` to this file). When stored on but the permission
 * was revoked in Android settings, `on` is false and `permission` tells the screen which hint to
 * show (`denied`: may ask again; `blocked`: only Android settings can enable it).
 */
export interface LockScreenCuesState {
  readonly on: boolean;
  readonly permission: NotificationPermissionState;
}
