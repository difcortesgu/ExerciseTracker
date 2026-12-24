import type { LockScreenCuesStore } from '@modules/settings/application/lock-screen-cues-store';

import { defineContract } from '../contract-harness';

/**
 * Contract of `LockScreenCuesStore` (S4-13b): run by `InMemoryLockScreenCuesStore` and
 * `SqliteLockScreenCuesStore`. Storage failures are covered by each implementation's own test.
 */
export const describeLockScreenCuesStoreContract = defineContract<LockScreenCuesStore>(
  'LockScreenCuesStore',
  (store) => {
    it('loads null before anything was saved (reads as off)', async () => {
      expect(await store().load()).toEqual({ ok: true, value: null });
    });

    it.each([true, false])('loads the saved choice (%s)', async (on) => {
      expect(await store().save(on)).toEqual({ ok: true, value: undefined });

      expect(await store().load()).toEqual({ ok: true, value: on });
    });

    it('replaces the saved choice', async () => {
      await store().save(true);

      await store().save(false);

      expect(await store().load()).toEqual({ ok: true, value: false });
    });
  },
);
