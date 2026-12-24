import type { SpeechSynthesizer } from '@modules/workout/application/ports/speech-synthesizer';
import type { CueOutputError } from '@modules/workout/application/workout-errors';
import type { Result } from '@shared/domain/result';

import { CueCallRecorder } from './cue-call-recorder';

type SpeechMethod = keyof SpeechSynthesizer;

/**
 * Fake `SpeechSynthesizer`: a voice is installed unless `{ available: false }`; records calls and
 * texts; `failOn(method)` arranges a failure.
 */
export class RecordingSpeechSynthesizer implements SpeechSynthesizer {
  private readonly recorder = new CueCallRecorder<SpeechMethod>('speech');
  private texts: readonly string[] = Object.freeze([]);
  private readonly available: boolean;

  constructor(options: { readonly available?: boolean } = {}) {
    this.available = options.available ?? true;
  }

  get calls(): readonly SpeechMethod[] {
    return this.recorder.calls;
  }

  get spoken(): readonly string[] {
    return this.texts;
  }

  failOn(method: SpeechMethod): this {
    this.recorder.failOn(method);
    return this;
  }

  isAvailable(): Promise<Result<boolean, CueOutputError>> {
    return this.recorder.answer('isAvailable', this.available);
  }

  speak(text: string): Promise<Result<void, CueOutputError>> {
    this.texts = Object.freeze([...this.texts, text]);
    return this.recorder.answer('speak', undefined);
  }

  stop(): Promise<Result<void, CueOutputError>> {
    return this.recorder.answer('stop', undefined);
  }
}
