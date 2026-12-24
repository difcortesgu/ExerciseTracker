import type { ScreenKeepAwake } from '@modules/workout/application/ports/screen-keep-awake';

import { defineContract } from '../contract-harness';

/** Contract every `ScreenKeepAwake` honours (S3-12, S3-14, A3): never throws. */
export const describeScreenKeepAwakeContract = defineContract<ScreenKeepAwake>(
  'ScreenKeepAwake',
  (keepAwake) => {
    it('activates, also when already active', async () => {
      expect(await keepAwake().activate()).toEqual({ ok: true, value: undefined });
      expect(await keepAwake().activate()).toEqual({ ok: true, value: undefined });
    });

    it('releases, harmlessly also when not active or released twice', async () => {
      expect(await keepAwake().release()).toEqual({ ok: true, value: undefined });
      await keepAwake().activate();
      expect(await keepAwake().release()).toEqual({ ok: true, value: undefined });
      expect(await keepAwake().release()).toEqual({ ok: true, value: undefined });
    });
  },
);
