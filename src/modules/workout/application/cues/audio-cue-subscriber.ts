import { ok, type Result } from '@shared/domain/result';

import type { AudioCuePlayer } from '../ports/audio-cue-player';
import type { SessionEvent } from '../session/session-events';
import type { WorkoutEventSubscriber } from './workout-event-bus';
import type { CueOutputError } from '../workout-errors';

/**
 * **Observer** subscriber for beeps (S3-12, A6): a short beep per 3-2-1 tick, a long beep at every
 * step start. Wrapped by the composition root in the stale filter and error isolation Decorators.
 */
export function createAudioCueSubscriber(player: AudioCuePlayer): WorkoutEventSubscriber {
  return Object.freeze({
    name: 'AudioCueSubscriber',
    handle(event: SessionEvent): Promise<Result<void, CueOutputError>> {
      switch (event.type) {
        case 'CountdownTick':
          return player.play('shortBeep');
        case 'StepStarted':
          return player.play('longBeep');
        default:
          return Promise.resolve(ok(undefined));
      }
    },
  });
}
