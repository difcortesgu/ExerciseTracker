import type { SessionEvent } from '../session/session-events';
import type { DeliveryContext, WorkoutEventBus, WorkoutEventSubscriber } from './workout-event-bus';

/**
 * **Observer** subject of one workout session (S3-11, ADR-006 §T4): delivers each event to every
 * subscriber, events in order and subscribers in registration order, one delivery at a time so
 * cues never overtake each other. The subscribers it gets from the composition root are already
 * wrapped in `withErrorIsolation`, which is what keeps `publish` from rejecting.
 */
export function createWorkoutEventBus(
  subscribers: readonly WorkoutEventSubscriber[],
): WorkoutEventBus {
  return Object.freeze({
    async publish(events: readonly SessionEvent[], context: DeliveryContext): Promise<void> {
      const deliveries = events.flatMap((event) =>
        subscribers.map((subscriber) => () => subscriber.handle(event, context)),
      );
      // Chained, not parallel: a beep must not overtake the voice cue of an earlier event.
      await deliveries.reduce<Promise<unknown>>(
        (previous, deliver) => previous.then(deliver),
        Promise.resolve(),
      );
    },
  });
}
