import type { Logger } from '@shared/application/logger';
import type { Duration } from '@shared/domain/duration';
import { ok, type Result } from '@shared/domain/result';

import type { SessionEvent } from '../session/session-events';
import { isStaleEvent } from './stale-events';
import type { DeliveryContext, WorkoutEventSubscriber } from './workout-event-bus';
import type { CueOutputError } from '../workout-errors';

const DELIVERED: Result<void, CueOutputError> = ok(undefined);

/**
 * **Decorator** (S3-12, ADR-002 §4, ADR-006 §T4): a cue that answers an error or throws is logged
 * once through `Logger` and reported as handled, so the other subscribers still get the event and
 * the timer never notices a failing speaker or vibrator.
 */
export function withErrorIsolation(
  subscriber: WorkoutEventSubscriber,
  logger: Logger,
): WorkoutEventSubscriber {
  const describe = (event: SessionEvent) => ({ subscriber: subscriber.name, event: event.type });
  return Object.freeze({
    name: subscriber.name,
    async handle(event: SessionEvent, context: DeliveryContext) {
      try {
        const result = await subscriber.handle(event, context);
        if (!result.ok) {
          const { code, details } = result.error;
          logger.error('A workout cue failed.', { ...describe(event), code, details });
        }
      } catch (error: unknown) {
        logger.error('A workout cue threw.', { ...describe(event), cause: String(error) });
      }
      return DELIVERED;
    },
  });
}

/**
 * **Decorator** (S3-12, S3-15, ADR-006 §T6): drops events older than `threshold` at delivery, so a
 * catch-up after the background replays no beep, voice or vibration (the snapshot still updates).
 */
export function withStaleEventFilter(
  subscriber: WorkoutEventSubscriber,
  threshold: Duration,
): WorkoutEventSubscriber {
  return Object.freeze({
    name: subscriber.name,
    handle: (event: SessionEvent, context: DeliveryContext) =>
      isStaleEvent(event, context, threshold)
        ? Promise.resolve(DELIVERED)
        : subscriber.handle(event, context),
  });
}
