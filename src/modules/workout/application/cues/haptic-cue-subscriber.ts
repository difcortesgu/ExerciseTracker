import { ok, type Result } from '@shared/domain/result';

import type { HapticFeedback } from '../ports/haptic-feedback';
import type { SessionEvent } from '../session/session-events';
import type { WorkoutEventSubscriber } from './workout-event-bus';
import type { CueOutputError } from '../workout-errors';

/**
 * **Observer** subscriber for vibration (S3-12, A6): light per 3-2-1 tick, medium at every step
 * start, success when the workout completes (nothing when it was ended early).
 */
export function createHapticCueSubscriber(haptics: HapticFeedback): WorkoutEventSubscriber {
  return Object.freeze({
    name: 'HapticCueSubscriber',
    handle(event: SessionEvent): Promise<Result<void, CueOutputError>> {
      switch (event.type) {
        case 'CountdownTick':
          return haptics.play('light');
        case 'StepStarted':
          return haptics.play('medium');
        case 'WorkoutFinished':
          return event.reason === 'completed'
            ? haptics.play('success')
            : Promise.resolve(ok(undefined));
        default:
          return Promise.resolve(ok(undefined));
      }
    },
  });
}
