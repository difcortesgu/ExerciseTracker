import * as Speech from 'expo-speech';

import type { Result } from '@shared/domain/result';

import type { SpeechSynthesizer } from '../application/ports/speech-synthesizer';
import type { CueOutputError } from '../application/workout-errors';

import { nativeCueCall } from './native-cue-call';

/** "en_US" and "en-us" name the same language as "en-US". */
const normalised = (language: string): string => language.replace('_', '-').toLowerCase();

/**
 * **Adapter**: voice cues over expo-speech (S3-13, ADR-006 §T5) in one language (Q12). Speaking
 * stops the current utterance first, so cues never queue up behind each other. Never throws.
 */
export class ExpoSpeechSynthesizer implements SpeechSynthesizer {
  constructor(private readonly language: string) {}

  isAvailable(): Promise<Result<boolean, CueOutputError>> {
    return nativeCueCall('speech', async () => {
      const voices = await Speech.getAvailableVoicesAsync();
      const wanted = normalised(this.language);
      return voices.some((voice) => normalised(voice.language) === wanted);
    });
  }

  speak(text: string): Promise<Result<void, CueOutputError>> {
    return nativeCueCall('speech', async () => {
      await Speech.stop();
      Speech.speak(text, { language: this.language });
    });
  }

  stop(): Promise<Result<void, CueOutputError>> {
    return nativeCueCall('speech', () => Speech.stop());
  }
}
