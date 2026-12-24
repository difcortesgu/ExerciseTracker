import { describeLockScreenCuesStoreContract } from '@test/contracts/settings/lock-screen-cues-store.contract';

import { InMemoryLockScreenCuesStore } from './in-memory-lock-screen-cues-store';

describeLockScreenCuesStoreContract(
  'InMemoryLockScreenCuesStore',
  () => new InMemoryLockScreenCuesStore(),
);

describe('InMemoryLockScreenCuesStore test helpers', () => {
  it('starts with an arranged choice', async () => {
    expect(await new InMemoryLockScreenCuesStore(true).load()).toEqual({ ok: true, value: true });
  });

  it('fails with settings.storageFailed (never throws) until it recovers', async () => {
    const store = new InMemoryLockScreenCuesStore();
    const failure = {
      ok: false,
      error: expect.objectContaining({
        code: 'settings.storageFailed',
        details: { cause: 'disk' },
      }),
    };

    store.failWith('disk');

    expect(await store.load()).toEqual(failure);
    expect(await store.save(true)).toEqual(failure);
    store.recover();
    expect(await store.load()).toEqual({ ok: true, value: null });
  });
});
