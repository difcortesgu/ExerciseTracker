import { ok, type Result } from '@shared/domain/result';

import { CUE_TEXTS, stepStartedText } from './cue-texts';
import type { SessionEvent } from '../session/session-events';
import type { SpeechSynthesizer } from '../ports/speech-synthesizer';
import type { WorkoutEventSubscriber } from './workout-event-bus';
import type { CueOutputError } from '../workout-errors';

/**
 * **Observer** subscriber for spoken cues (S3-12, A6): the step-start text, "Paused", "Go" and
 * "Workout complete" (no voice when ended early); stops speaking when the app goes to the
 * background or the player is left (S3-15). The port stops a running utterance before a new one,
 * so no queue builds up. Wording comes only from `cue-texts.ts`.
 */
export function createVoiceCueSubscriber(speech: SpeechSynthesizer): WorkoutEventSubscriber {
  return Object.freeze({
    name: 'VoiceCueSubscriber',
    handle(event: SessionEvent): Promise<Result<void, CueOutputError>> {
      switch (event.type) {
        case 'StepStarted':
          return speech.speak(stepStartedText(event.step, event.next));
        case 'WorkoutPaused':
          return speech.speak(CUE_TEXTS.paused);
        case 'WorkoutResumed':
          return speech.speak(CUE_TEXTS.resumed);
        case 'WorkoutFinished':
          return event.reason === 'completed'
            ? speech.speak(CUE_TEXTS.workoutComplete)
            : Promise.resolve(ok(undefined));
        case 'SessionBackgrounded':
        case 'SessionDisposed':
          return speech.stop();
        default:
          return Promise.resolve(ok(undefined));
      }
    },
  });
}
