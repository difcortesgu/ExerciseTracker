import type { NotificationPermissionState } from '@shared/domain/notification-permission';

import { createToken } from './di/token';

/**
 * Port: the Android notification permission (ADR-007 §5, S4-12). Shared because settings requests
 * it (the Lock-screen cues toggle, Q4) and the composition of "lock-screen cues on" reads it.
 * Adapter: `shared/infrastructure/notifications/expo-notification-permission.ts`; fake:
 * `test/fakes/fake-notification-permission.ts`; both pass
 * `test/contracts/notification-permission.contract.ts`.
 *
 * Contract: never throws or rejects; a native failure reads as `denied` (logged by the adapter).
 * Only `SetLockScreenCues` may call `request()`: no prompt ever starts from a workout (S4-13).
 */
export interface NotificationPermission {
  /** The current state, without prompting. */
  status(): Promise<NotificationPermissionState>;
  /** Shows the system dialog when Android still allows it; otherwise returns the state as is. */
  request(): Promise<NotificationPermissionState>;
}

export const NotificationPermissionToken = createToken<NotificationPermission>(
  'shared.NotificationPermission',
);
