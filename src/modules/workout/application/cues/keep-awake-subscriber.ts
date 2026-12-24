import { ok, type Result } from '@shared/domain/result';

import type { ScreenKeepAwake } from '../ports/screen-keep-awake';
import type { SessionEvent } from '../session/session-events';
import type { WorkoutEventSubscriber } from './workout-event-bus';
import type { CueOutputError } from '../workout-errors';

/**
 * **Observer** subscriber that keeps the screen on (S3-12, S3-15, A3): on from `WorkoutStarted`
 * (also while paused) and again on `SessionForegrounded`; released on `WorkoutFinished`, on
 * `SessionBackgrounded` and when the player is left (`SessionDisposed`). The session publishes
 * `SessionForegrounded` only while the workout is still running, so a workout that finished in
 * the background does not turn keep-awake back on behind the summary.
 */
export function createKeepAwakeSubscriber(keepAwake: ScreenKeepAwake): WorkoutEventSubscriber {
  return Object.freeze({
    name: 'KeepAwakeSubscriber',
    handle(event: SessionEvent): Promise<Result<void, CueOutputError>> {
      switch (event.type) {
        case 'WorkoutStarted':
        case 'SessionForegrounded':
          return keepAwake.activate();
        case 'WorkoutFinished':
        case 'SessionBackgrounded':
        case 'SessionDisposed':
          return keepAwake.release();
        default:
          return Promise.resolve(ok(undefined));
      }
    },
  });
}
