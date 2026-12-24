import { cueOutputFailure } from '@test/fakes/cue-output-failure';
import { RecordingEventSubscriber, type Delivery } from '@test/fakes/recording-event-subscriber';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { at } from '@test/support/workout-engine';

import { createWorkoutEventBus } from './create-workout-event-bus';
import type { SessionEvent } from '../session/session-events';
import { withErrorIsolation, withStaleEventFilter } from './subscriber-decorators';
import { STALE_CUE_THRESHOLD } from '../session/workout-timing';

const paused: SessionEvent = { type: 'WorkoutPaused', at: at(10), stepIndex: 2 };
const OK = { ok: true, value: undefined };

describe('withErrorIsolation (Decorator)', () => {
  it('passes events through and keeps the subscriber name', async () => {
    const inner = new RecordingEventSubscriber('VoiceCueSubscriber');
    const isolated = withErrorIsolation(inner, new RecordingLogger());

    expect(await isolated.handle(paused, { now: at(10) })).toEqual(OK);
    expect(isolated.name).toBe('VoiceCueSubscriber');
    expect(inner.eventTypes).toEqual(['WorkoutPaused']);
  });

  it('logs an error answer once and answers ok', async () => {
    const logger = new RecordingLogger();
    const isolated = withErrorIsolation(new RecordingEventSubscriber('Audio').failing(), logger);

    expect(await isolated.handle(paused, { now: at(10) })).toEqual(OK);
    expect(logger.entries).toEqual([
      {
        level: 'error',
        message: 'A workout cue failed.',
        context: {
          subscriber: 'Audio',
          event: 'WorkoutPaused',
          code: cueOutputFailure('audio').code,
          details: { output: 'audio' },
        },
      },
    ]);
  });

  it('logs a throw once and answers ok', async () => {
    const logger = new RecordingLogger();
    const isolated = withErrorIsolation(new RecordingEventSubscriber('Boom').throwing(), logger);

    expect(await isolated.handle(paused, { now: at(10) })).toEqual(OK);
    expect(logger.entries).toEqual([
      {
        level: 'error',
        message: 'A workout cue threw.',
        context: { subscriber: 'Boom', event: 'WorkoutPaused', cause: 'Error: Boom exploded' },
      },
    ]);
  });

  it('lets the other subscribers still receive the event', async () => {
    const log: Delivery[] = [];
    const logger = new RecordingLogger();
    const bus = createWorkoutEventBus(
      [
        new RecordingEventSubscriber('Boom', log).throwing(),
        new RecordingEventSubscriber('Fails', log).failing(),
        new RecordingEventSubscriber('Fine', log),
      ].map((subscriber) => withErrorIsolation(subscriber, logger)),
    );

    await bus.publish([paused], { now: at(10) });

    expect(log.map((delivery) => delivery.subscriber)).toEqual(['Boom', 'Fails', 'Fine']);
    expect(logger.entriesAt('error')).toHaveLength(2);
  });
});

describe('withStaleEventFilter (Decorator)', () => {
  it('delivers events up to the threshold old', async () => {
    const inner = new RecordingEventSubscriber('Haptics');
    const filtered = withStaleEventFilter(inner, STALE_CUE_THRESHOLD);

    await filtered.handle(paused, { now: at(10) });
    await filtered.handle(paused, { now: at(11) });

    expect(inner.eventTypes).toEqual(['WorkoutPaused', 'WorkoutPaused']);
    expect(filtered.name).toBe('Haptics');
  });

  it('drops older events and answers ok', async () => {
    const inner = new RecordingEventSubscriber();
    const filtered = withStaleEventFilter(inner, STALE_CUE_THRESHOLD);

    expect(await filtered.handle(paused, { now: at(11.001) })).toEqual(OK);
    expect(inner.deliveries).toEqual([]);
  });
});
