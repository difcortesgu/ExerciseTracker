import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { CueOutputError } from '../workout-errors';

export type CueSound = 'shortBeep' | 'longBeep';

/**
 * Port: plays the beeps (S3-12, S3-13). Adapter: expo-audio with bundled WAV assets
 * (`infrastructure/expo-audio-cue-player.ts`); fake: `RecordingAudioCuePlayer` (`test/fakes`).
 * Contract suite: `test/contracts/workout/audio-cue-player.contract.ts`. Never throws.
 */
export interface AudioCuePlayer {
  /** Sets the audio mode (duck other audio, Q11) and preloads every sound; at session start. */
  prepare(): Promise<Result<void, CueOutputError>>;
  /** Plays `sound` from its start, also while the previous one is still playing. */
  play(sound: CueSound): Promise<Result<void, CueOutputError>>;
  /** Frees the loaded sounds; at session end. Harmless when nothing is loaded. */
  release(): Promise<Result<void, CueOutputError>>;
}

export const AudioCuePlayerToken = createToken<AudioCuePlayer>('workout.AudioCuePlayer');
