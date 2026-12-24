import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioMode,
  type AudioPlayer,
  type AudioSource,
} from 'expo-audio';

import { err, ok, type Result } from '@shared/domain/result';

import type { AudioCuePlayer, CueSound } from '../application/ports/audio-cue-player';
import { cueOutputFailed, type CueOutputError } from '../application/workout-errors';

import { nativeCueCall } from './native-cue-call';

/** Q11: lower other audio (music) while a cue plays; no playback from the background (Sprint 4). */
export const CUE_AUDIO_MODE: Partial<AudioMode> = Object.freeze({
  interruptionMode: 'duckOthers',
  shouldPlayInBackground: false,
});

const SOUNDS: readonly CueSound[] = Object.freeze(['shortBeep', 'longBeep']);

/** The part of expo-audio's `AudioPlayer` the beeps use. */
type BeepPlayer = Pick<AudioPlayer, 'play' | 'seekTo' | 'remove'>;

/**
 * **Adapter**: the beeps over expo-audio (S3-13, ADR-006 §T5). `prepare` sets the audio mode and
 * loads one player per bundled WAV (so the first beep is not late); `play` rewinds before playing,
 * so a beep restarts even while the previous one still sounds. Never throws.
 */
export class ExpoAudioCuePlayer implements AudioCuePlayer {
  private players = new Map<CueSound, BeepPlayer>();

  constructor(private readonly sources: Readonly<Record<CueSound, AudioSource>>) {}

  prepare(): Promise<Result<void, CueOutputError>> {
    return nativeCueCall('audio', async () => {
      await setAudioModeAsync(CUE_AUDIO_MODE);
      if (this.players.size > 0) return;
      this.players = new Map(
        SOUNDS.map((sound) => [sound, createAudioPlayer(this.sources[sound])]),
      );
    });
  }

  play(sound: CueSound): Promise<Result<void, CueOutputError>> {
    const player = this.players.get(sound);
    if (player === undefined) return Promise.resolve(err(cueOutputFailed('audio')));
    return nativeCueCall('audio', async () => {
      await player.seekTo(0);
      player.play();
    });
  }

  release(): Promise<Result<void, CueOutputError>> {
    this.players.forEach((player) => player.remove());
    this.players = new Map();
    return Promise.resolve(ok(undefined));
  }
}
