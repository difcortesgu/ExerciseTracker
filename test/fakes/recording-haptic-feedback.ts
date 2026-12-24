import type {
  HapticFeedback,
  HapticPattern,
} from '@modules/workout/application/ports/haptic-feedback';
import type { CueOutputError } from '@modules/workout/application/workout-errors';
import type { Result } from '@shared/domain/result';

import { CueCallRecorder } from './cue-call-recorder';

/** Fake `HapticFeedback`: records the patterns; `failOn('play')` arranges a failure. */
export class RecordingHapticFeedback implements HapticFeedback {
  private readonly recorder = new CueCallRecorder<keyof HapticFeedback>('haptics');
  private patterns: readonly HapticPattern[] = Object.freeze([]);

  get played(): readonly HapticPattern[] {
    return this.patterns;
  }

  failOn(method: keyof HapticFeedback): this {
    this.recorder.failOn(method);
    return this;
  }

  play(pattern: HapticPattern): Promise<Result<void, CueOutputError>> {
    this.patterns = Object.freeze([...this.patterns, pattern]);
    return this.recorder.answer('play', undefined);
  }
}
