import { InMemoryUnitPreferencesStore } from '@test/fakes/in-memory-unit-preferences-store';
import { RecordingLogger } from '@test/fakes/recording-logger';

import { createSetUnitPreferences } from './set-unit-preferences';

function setUp() {
  const store = new InMemoryUnitPreferencesStore();
  const logger = new RecordingLogger();
  return { store, logger, setUnitPreferences: createSetUnitPreferences({ store, logger }) };
}

describe('createSetUnitPreferences (S2-14)', () => {
  it('stores the chosen units', async () => {
    const { setUnitPreferences, store } = setUp();

    expect(await setUnitPreferences({ weight: 'lb', distance: 'imperial' })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await store.load()).toEqual({ ok: true, value: { weight: 'lb', distance: 'imperial' } });
  });

  it('returns and logs a storage failure', async () => {
    const { setUnitPreferences, store, logger } = setUp();
    store.failWith('disk');

    expect(await setUnitPreferences({ weight: 'lb', distance: 'metric' })).toMatchObject({
      ok: false,
      error: { code: 'settings.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
