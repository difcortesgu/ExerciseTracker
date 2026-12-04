import type { UnitPreferencesStore } from '@modules/settings/application/unit-preferences-store';

import { defineContract } from '../contract-harness';

/**
 * Contract of `UnitPreferencesStore` (S2-14): run by `InMemoryUnitPreferencesStore` and
 * `SqliteUnitPreferencesStore` (fresh `:memory:` database per case). Storage failures are covered by
 * each implementation's own test.
 */
export const describeUnitPreferencesStoreContract = defineContract<UnitPreferencesStore>(
  'UnitPreferencesStore',
  (store) => {
    it('loads null before anything was saved', async () => {
      expect(await store().load()).toEqual({ ok: true, value: null });
    });

    it('loads what was saved', async () => {
      expect(await store().save({ weight: 'lb', distance: 'imperial' })).toEqual({
        ok: true,
        value: undefined,
      });

      expect(await store().load()).toEqual({
        ok: true,
        value: { weight: 'lb', distance: 'imperial' },
      });
    });

    it('replaces the saved preference', async () => {
      await store().save({ weight: 'lb', distance: 'imperial' });

      await store().save({ weight: 'kg', distance: 'imperial' });

      expect(await store().load()).toEqual({
        ok: true,
        value: { weight: 'kg', distance: 'imperial' },
      });
    });
  },
);
