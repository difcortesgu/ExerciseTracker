import longBeep from '@assets/sounds/beep-long.wav';
import shortBeep from '@assets/sounds/beep-short.wav';
import type { AudioSource } from 'expo-audio';

import type { CueSound } from '../application/ports/audio-cue-player';

/**
 * The bundled beeps (S3-13), generated in-repo by `tooling/sounds` (`npm run sounds:generate`;
 * own licence, see `assets/sounds/README.md`). Wired into `ExpoAudioCuePlayer` by the composition
 * root.
 */
export const CUE_SOUND_ASSETS: Readonly<Record<CueSound, AudioSource>> = Object.freeze({
  shortBeep,
  longBeep,
});
