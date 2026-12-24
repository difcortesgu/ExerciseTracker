import { RecordingEventSubscriber, type Delivery } from '@test/fakes/recording-event-subscriber';
import { at } from '@test/support/workout-engine';

import { createWorkoutEventBus } from './create-workout-event-bus';
import type { SessionEvent } from '../session/session-events';

const events: readonly SessionEvent[] = [
  { type: 'WorkoutStarted', at: at(0) },
  { type: 'WorkoutPaused', at: at(1), stepIndex: 0 },
];

describe('createWorkoutEventBus (Observer)', () => {
  it('delivers each event to every subscriber, events in order, subscribers in registration order', async () => {
    const log: Delivery[] = [];
    const bus = createWorkoutEventBus([
      new RecordingEventSubscriber('First', log),
      new RecordingEventSubscriber('Second', log),
    ]);

    await bus.publish(events, { now: at(1) });

    expect(log.map(({ subscriber, event }) => `${subscriber}:${event.type}`)).toEqual([
      'First:WorkoutStarted',
      'Second:WorkoutStarted',
      'First:WorkoutPaused',
      'Second:WorkoutPaused',
    ]);
    expect(log.every((delivery) => delivery.context.now === at(1))).toBe(true);
  });

  it('delivers nothing for no events', async () => {
    const subscriber = new RecordingEventSubscriber();

    await createWorkoutEventBus([subscriber]).publish([], { now: at(0) });

    expect(subscriber.deliveries).toEqual([]);
  });
});
