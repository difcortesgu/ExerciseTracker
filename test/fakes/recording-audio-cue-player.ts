import type { AudioCuePlayer, CueSound } from '@modules/workout/application/ports/audio-cue-player';
import type { CueOutputError } from '@modules/workout/application/workout-errors';
import type { Result } from '@shared/domain/result';

import { CueCallRecorder } from './cue-call-recorder';

type AudioMethod = keyof AudioCuePlayer;

/**
 * Fake `AudioCuePlayer`: records calls and sounds; `failOn(method)` arranges a failure and
 * `hold(method)` makes the next call land only when resumed.
 */
export class RecordingAudioCuePlayer implements AudioCuePlayer {
  private readonly recorder = new CueCallRecorder<AudioMethod>('audio');
  private sounds: readonly CueSound[] = Object.freeze([]);

  get calls(): readonly AudioMethod[] {
    return this.recorder.calls;
  }

  get played(): readonly CueSound[] {
    return this.sounds;
  }

  failOn(method: AudioMethod): this {
    this.recorder.failOn(method);
    return this;
  }

  hold(method: AudioMethod): () => void {
    return this.recorder.hold(method);
  }

  prepare(): Promise<Result<void, CueOutputError>> {
    return this.recorder.answer('prepare', undefined);
  }

  play(sound: CueSound): Promise<Result<void, CueOutputError>> {
    this.sounds = Object.freeze([...this.sounds, sound]);
    return this.recorder.answer('play', undefined);
  }

  release(): Promise<Result<void, CueOutputError>> {
    return this.recorder.answer('release', undefined);
  }
}
