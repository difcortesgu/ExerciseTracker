import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { CueOutputError } from '../workout-errors';

/**
 * Port: speaks the voice cues (S3-12, S3-13) in the cue language (Q12, `en-US`, given to the
 * adapter by the composition root). Adapter: expo-speech (`infrastructure/expo-speech-synthesizer.ts`);
 * fake: `RecordingSpeechSynthesizer`. Contract suite:
 * `test/contracts/workout/speech-synthesizer.contract.ts`. Never throws.
 */
export interface SpeechSynthesizer {
  /** Whether a voice for the cue language is installed (`ok(false)` → "Voice cues unavailable"). */
  isAvailable(): Promise<Result<boolean, CueOutputError>>;
  /** Stops the current utterance, then speaks `text` (no queue builds up). */
  speak(text: string): Promise<Result<void, CueOutputError>>;
  /** Stops the current utterance; harmless when silent. */
  stop(): Promise<Result<void, CueOutputError>>;
}

export const SpeechSynthesizerToken = createToken<SpeechSynthesizer>('workout.SpeechSynthesizer');
