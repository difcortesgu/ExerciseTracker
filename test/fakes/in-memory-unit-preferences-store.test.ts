import { describeUnitPreferencesStoreContract } from '@test/contracts/settings/unit-preferences-store.contract';

import { InMemoryUnitPreferencesStore } from './in-memory-unit-preferences-store';

describeUnitPreferencesStoreContract(
  'InMemoryUnitPreferencesStore',
  () => new InMemoryUnitPreferencesStore(),
);

describe('InMemoryUnitPreferencesStore test helpers', () => {
  it('starts with an arranged preference', async () => {
    const store = new InMemoryUnitPreferencesStore({ weight: 'lb', distance: 'metric' });

    expect(await store.load()).toEqual({ ok: true, value: { weight: 'lb', distance: 'metric' } });
  });

  it('fails with settings.storageFailed (never throws) until it recovers', async () => {
    const store = new InMemoryUnitPreferencesStore();
    const failure = {
      ok: false,
      error: expect.objectContaining({
        code: 'settings.storageFailed',
        details: { cause: 'disk' },
      }),
    };

    store.failWith('disk');

    expect(await store.load()).toEqual(failure);
    expect(await store.save({ weight: 'kg', distance: 'metric' })).toEqual(failure);
    store.recover();
    expect(await store.load()).toEqual({ ok: true, value: null });
  });
});
