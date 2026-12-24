import { RecordingEventSubscriber } from '@test/fakes/recording-event-subscriber';
import { flushPromises } from '@test/support/flush-promises';
import { aWorkoutSessionFixture } from '@test/support/workout-session-fixture';

import { ok } from '@shared/domain/result';

describe('createWorkoutSession: dispose', () => {
  it('stops the ticker and the lifecycle watch, publishes SessionDisposed, then releases the sounds', async () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();

    session.dispose();
    session.dispose();
    await flushPromises();

    expect(fixture.ticker.isRunning).toBe(false);
    expect(fixture.lifecycle.listenerCount).toBe(0);
    expect(fixture.cues.eventTypes.filter((type) => type === 'SessionDisposed')).toHaveLength(1);
    expect(fixture.audio.calls).toEqual(['release']);
    expect(fixture.disposals).toBe(1);
  });

  it('logs a failing sound release', async () => {
    const fixture = aWorkoutSessionFixture();
    fixture.audio.failOn('release');

    fixture.start().dispose();
    await flushPromises();

    expect(fixture.logger.entriesAt('warn').map((entry) => entry.message)).toEqual([
      'The workout sounds could not be released.',
    ]);
  });

  it('hands onDispose a promise that settles only after the sounds are released (M1)', async () => {
    const fixture = aWorkoutSessionFixture();
    const resume = fixture.audio.hold('release');
    const settled = jest.fn();

    fixture.start().dispose();
    void fixture.disposalSettled?.then(settled);
    await flushPromises();

    expect(fixture.disposals).toBe(1);
    expect(settled).not.toHaveBeenCalled();

    resume();
    await flushPromises();

    expect(fixture.audio.calls).toEqual(['release']);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('logs a rejecting sound release and still settles the disposal (M1)', async () => {
    const fixture = aWorkoutSessionFixture({
      audioCuePlayer: {
        prepare: () => Promise.resolve(ok(undefined)),
        play: () => Promise.resolve(ok(undefined)),
        release: () => Promise.reject(new Error('Native release crashed')),
      },
    });

    fixture.start().dispose();

    await expect(fixture.disposalSettled).resolves.toBeUndefined();
    expect(fixture.logger.entriesAt('error')).toEqual([
      {
        level: 'error',
        message: 'The workout sounds could not be released.',
        context: { cause: 'Error: Native release crashed' },
      },
    ]);
  });

  it('logs an event delivery that rejected instead of leaving it unhandled', async () => {
    const fixture = aWorkoutSessionFixture({
      cueSubscribers: [new RecordingEventSubscriber('Undecorated').throwing()],
    });

    fixture.start();
    await flushPromises();

    expect(fixture.logger.entriesAt('error')).toEqual([
      {
        level: 'error',
        message: 'Workout events could not be delivered.',
        context: { cause: 'Error: Undecorated exploded' },
      },
    ]);
  });
});
