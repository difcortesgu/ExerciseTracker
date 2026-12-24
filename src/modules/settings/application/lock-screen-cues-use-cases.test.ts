import { FakeNotificationPermission } from '@test/fakes/fake-notification-permission';
import { InMemoryLockScreenCuesStore } from '@test/fakes/in-memory-lock-screen-cues-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap } from '@test/support/unwrap';

import { createGetLockScreenCues } from './get-lock-screen-cues';
import { createSetLockScreenCues } from './set-lock-screen-cues';

function aSetting(stored: boolean | null = null, permission = new FakeNotificationPermission()) {
  const store = new InMemoryLockScreenCuesStore(stored);
  const logger = new RecordingLogger();
  const deps = { store, permission, logger };
  return {
    store,
    permission,
    logger,
    get: createGetLockScreenCues(deps),
    set: createSetLockScreenCues(deps),
  };
}

describe('GetLockScreenCues (S4-13b)', () => {
  it('is off on a fresh install and never prompts', async () => {
    const { get, permission } = aSetting();

    expect(unwrap(await get())).toEqual({ on: false, stored: false, permission: 'denied' });
    expect(permission.requestCount).toBe(0);
  });

  it('reads as off with the stored choice when the permission was revoked', async () => {
    const permission = new FakeNotificationPermission('granted');
    permission.revoke('blocked');

    const { get } = aSetting(true, permission);

    expect(unwrap(await get())).toEqual({ on: false, stored: true, permission: 'blocked' });
  });

  it('passes a storage failure on and logs it', async () => {
    const { get, store, logger } = aSetting();
    store.failWith('disk');

    expect(await get()).toMatchObject({ ok: false, error: { code: 'settings.storageFailed' } });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});

describe('SetLockScreenCues (S4-13b, Q4)', () => {
  it('asks for the permission when turned on and stores on when granted', async () => {
    const { set, store, permission } = aSetting();

    expect(unwrap(await set(true))).toEqual({ on: true, stored: true, permission: 'granted' });
    expect(permission.requestCount).toBe(1);
    expect(unwrap(await store.load())).toBe(true);
  });

  it.each(['denied', 'blocked'] as const)(
    'keeps it off when the dialog answers %s',
    async (answer) => {
      const { set, store } = aSetting(null, new FakeNotificationPermission('denied', answer));

      expect(unwrap(await set(true))).toEqual({ on: false, stored: false, permission: answer });
      expect(unwrap(await store.load())).toBe(false);
    },
  );

  it('stores off when turned off, without touching the permission', async () => {
    const { set, permission } = aSetting(true, new FakeNotificationPermission('granted'));

    expect(unwrap(await set(false))).toEqual({ on: false, stored: false, permission: 'granted' });
    expect(permission.requestCount).toBe(0);
  });

  it('passes a storage failure on and logs it', async () => {
    const { set, store, logger } = aSetting();
    store.failWith('disk');

    expect(await set(true)).toMatchObject({ ok: false, error: { code: 'settings.storageFailed' } });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
