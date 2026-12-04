import { InMemoryUnitPreferencesStore } from '@test/fakes/in-memory-unit-preferences-store';
import { RecordingLogger } from '@test/fakes/recording-logger';

import { DEFAULT_UNITS } from '../domain/unit-preferences';

import { createGetUnitPreferences } from './get-unit-preferences';

function setUp(store = new InMemoryUnitPreferencesStore()) {
  const logger = new RecordingLogger();
  return { store, logger, getUnitPreferences: createGetUnitPreferences({ store, logger }) };
}

describe('createGetUnitPreferences (S2-14)', () => {
  it('answers DEFAULT_UNITS when nothing was saved', async () => {
    expect(await setUp().getUnitPreferences()).toEqual({ ok: true, value: DEFAULT_UNITS });
  });

  it('answers the saved preference', async () => {
    const store = new InMemoryUnitPreferencesStore({ weight: 'lb', distance: 'imperial' });

    expect(await setUp(store).getUnitPreferences()).toEqual({
      ok: true,
      value: { weight: 'lb', distance: 'imperial' },
    });
  });

  it('returns and logs a storage failure', async () => {
    const { getUnitPreferences, store, logger } = setUp();
    store.failWith('disk');

    expect(await getUnitPreferences()).toMatchObject({
      ok: false,
      error: { code: 'settings.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toEqual([
      expect.objectContaining({
        context: expect.objectContaining({ code: 'settings.storageFailed' }),
      }),
    ]);
  });
});
