import { at } from '@test/support/workout-engine';

import { cueOutputFailure } from './cue-output-failure';
import { RecordingEventSubscriber, type Delivery } from './recording-event-subscriber';

const started = { type: 'WorkoutStarted', at: at(0) } as const;
const context = { now: at(0) };

describe('RecordingEventSubscriber', () => {
  it('records each delivery and its own event types, also in a shared log', async () => {
    const shared: Delivery[] = [];
    const first = new RecordingEventSubscriber('First', shared);
    const second = new RecordingEventSubscriber('Second', shared);

    await first.handle(started, context);
    await second.handle(started, context);

    expect(first.deliveries.map((delivery) => delivery.subscriber)).toEqual(['First', 'Second']);
    expect(first.eventTypes).toEqual(['WorkoutStarted']);
  });

  it('answers ok, an arranged error, or throws', async () => {
    expect(await new RecordingEventSubscriber().handle(started, context)).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await new RecordingEventSubscriber().failing().handle(started, context)).toEqual({
      ok: false,
      error: cueOutputFailure('audio'),
    });
    expect(() => new RecordingEventSubscriber('Boom').throwing().handle(started, context)).toThrow(
      'Boom exploded',
    );
  });
});
