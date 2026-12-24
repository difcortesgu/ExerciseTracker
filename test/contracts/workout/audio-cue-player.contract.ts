import type { AudioCuePlayer, CueSound } from '@modules/workout/application/ports/audio-cue-player';

import { defineContract } from '../contract-harness';

const SOUNDS: readonly CueSound[] = ['shortBeep', 'longBeep'];

/** Contract every `AudioCuePlayer` honours (S3-12, S3-13): never throws, `ok` when the device plays. */
export const describeAudioCuePlayerContract = defineContract<AudioCuePlayer>(
  'AudioCuePlayer',
  (player) => {
    it('prepares the sounds', async () => {
      expect(await player().prepare()).toEqual({ ok: true, value: undefined });
    });

    it.each(SOUNDS)('plays the %s once prepared, also twice in a row', async (sound) => {
      await player().prepare();

      expect(await player().play(sound)).toEqual({ ok: true, value: undefined });
      expect(await player().play(sound)).toEqual({ ok: true, value: undefined });
    });

    it('releases the sounds, harmlessly also when nothing is loaded or released twice', async () => {
      expect(await player().release()).toEqual({ ok: true, value: undefined });
      await player().prepare();
      expect(await player().release()).toEqual({ ok: true, value: undefined });
      expect(await player().release()).toEqual({ ok: true, value: undefined });
    });
  },
);
