import { FakeScreenKeepAwake } from '@test/fakes/fake-screen-keep-awake';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { RecordingSpeechSynthesizer } from '@test/fakes/recording-speech-synthesizer';
import { flushPromises } from '@test/support/flush-promises';
import { at } from '@test/support/workout-engine';
import {
  aSessionTimeline,
  aWorkoutSessionFixture,
  SESSION_STEPS,
} from '@test/support/workout-session-fixture';

import { toSeconds } from '@shared/domain/duration';

import { createKeepAwakeSubscriber } from '../cues/keep-awake-subscriber';
import { withErrorIsolation, withStaleEventFilter } from '../cues/subscriber-decorators';
import { createVoiceCueSubscriber } from '../cues/voice-cue-subscriber';
import type { WorkoutSnapshot } from './workout-snapshot';
import { STALE_CUE_THRESHOLD } from './workout-timing';

const remaining = ({ timing }: WorkoutSnapshot): number | null =>
  timing.mode === 'countdown' ? toSeconds(timing.remaining) : null;

describe('WorkoutSession in the background (S3-15)', () => {
  it('stops the ticker and publishes SessionBackgrounded at once; no state change', async () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(10);
    const before = session.snapshot();

    fixture.lifecycle.moveTo('background');
    await flushPromises();

    expect(fixture.ticker.isRunning).toBe(false);
    expect(fixture.cues.deliveries.at(-1)?.event).toEqual({
      type: 'SessionBackgrounded',
      at: at(10),
    });
    expect(session.snapshot()).toBe(before);
  });

  it('rebuilds from the clock on return: the running step with its remaining time', async () => {
    const fixture = aWorkoutSessionFixture();
    const timeline = aSessionTimeline();
    const session = fixture.start();
    fixture.tickAfter(46);
    fixture.lifecycle.moveTo('background');
    fixture.elapse(30);

    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(session.snapshot().current).toEqual(timeline.steps[SESSION_STEPS.pushupsSet2]);
    expect(remaining(session.snapshot())).toBe(29);
    expect(fixture.cues.deliveries.at(-1)).toEqual({
      subscriber: 'Cues',
      event: { type: 'SessionForegrounded', at: at(76) },
      context: { now: at(76) },
    });
    expect(fixture.ticker.isRunning).toBe(true);
    expect(fixture.ticker.startCount).toBe(2);
  });

  it('logs the sets that ended meanwhile with their prefill, opens no sheet, and waits at a rep-based step', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(1);
    fixture.lifecycle.moveTo('background');
    fixture.elapse(300);

    fixture.lifecycle.moveTo('active');

    const { setLogs, logSheet, phase, current } = session.snapshot();
    expect(setLogs.map((entry) => [entry.stepIndex, entry.log.completedAt])).toEqual([
      [SESSION_STEPS.pushupsSet1, at(45)],
      [SESSION_STEPS.pushupsSet2, at(105)],
    ]);
    expect(logSheet).toBeNull();
    expect(phase).toBe('work');
    expect(current?.kind).toBe('work-reps');
  });

  it('is still paused with the same remaining time after returning', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(10);
    session.dispatch({ type: 'pause' });
    fixture.lifecycle.moveTo('background');
    fixture.elapse(60);

    fixture.lifecycle.moveTo('active');

    expect(session.snapshot().phase).toBe('paused');
    expect(remaining(session.snapshot())).toBe(35);
  });

  it('shows the summary with the last step’s end when it finished meanwhile; nothing restarts', async () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(110);
    session.dispatch({ type: 'done' });
    fixture.lifecycle.moveTo('background');
    fixture.elapse(100);

    fixture.lifecycle.moveTo('active');
    fixture.lifecycle.moveTo('background');
    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(session.snapshot().record?.finishedAt).toBe(at(120));
    expect(fixture.cues.eventTypes).not.toContain('SessionForegrounded');
    expect(fixture.ticker.isRunning).toBe(false);
  });

  it('replays no cue from the background, re-activates keep-awake, and cues live steps again', async () => {
    const speech = new RecordingSpeechSynthesizer();
    const keepAwake = new FakeScreenKeepAwake();
    const logger = new RecordingLogger();
    const fixture = aWorkoutSessionFixture({
      cueSubscribers: [createVoiceCueSubscriber(speech), createKeepAwakeSubscriber(keepAwake)]
        .map((subscriber) => withStaleEventFilter(subscriber, STALE_CUE_THRESHOLD))
        .map((subscriber) => withErrorIsolation(subscriber, logger)),
    });
    fixture.start();
    fixture.tickAfter(46);
    fixture.lifecycle.moveTo('background');
    await flushPromises();
    const spokenBefore = speech.spoken;
    expect(keepAwake.isActive).toBe(false);

    fixture.elapse(30);
    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(speech.spoken).toEqual(spokenBefore);
    expect(speech.calls.at(-1)).toBe('stop');
    expect(keepAwake.isActive).toBe(true);

    fixture.tickAfter(29);
    await flushPromises();

    expect(speech.spoken.at(-1)).toBe('Squats, 12 reps');
    expect(logger.entries).toEqual([]);
  });
});
