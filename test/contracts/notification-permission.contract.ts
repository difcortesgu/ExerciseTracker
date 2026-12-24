import type { NotificationPermission } from '@shared/application/notification-permission';

import { defineContract } from './contract-harness';

const STATES = ['granted', 'denied', 'blocked'];

/**
 * Contract of `NotificationPermission` (S4-12, ADR-007 §5): run by `FakeNotificationPermission`
 * and `ExpoNotificationPermission` (native module mocked at its boundary). The state is an
 * explicit value, never an exception.
 */
export const describeNotificationPermissionContract = defineContract<NotificationPermission>(
  'NotificationPermission',
  (permission) => {
    it('reads the state without prompting', async () => {
      expect(STATES).toContain(await permission().status());
    });

    it('answers a request with the resulting state', async () => {
      expect(STATES).toContain(await permission().request());
    });

    it('reads the state a request led to', async () => {
      const answered = await permission().request();

      expect(await permission().status()).toBe(answered);
    });
  },
);
