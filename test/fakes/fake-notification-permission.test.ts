import { describeNotificationPermissionContract } from '@test/contracts/notification-permission.contract';

import { FakeNotificationPermission } from './fake-notification-permission';

describeNotificationPermissionContract(
  'FakeNotificationPermission',
  () => new FakeNotificationPermission(),
);

describe('FakeNotificationPermission', () => {
  it('starts not asked yet (denied) and grants on request by default', async () => {
    const permission = new FakeNotificationPermission();

    expect(await permission.status()).toBe('denied');
    expect(await permission.request()).toBe('granted');
    expect(permission.requestCount).toBe(1);
  });

  it('answers what the arranged dialog answers', async () => {
    const permission = new FakeNotificationPermission('denied', 'blocked');

    expect(await permission.request()).toBe('blocked');
    expect(await permission.status()).toBe('blocked');
  });

  it('shows no dialog once blocked, and can be revoked in "Android settings"', async () => {
    const permission = new FakeNotificationPermission('granted');

    permission.revoke('blocked');

    expect(await permission.request()).toBe('blocked');
  });
});
