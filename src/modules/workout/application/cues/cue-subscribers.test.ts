import {
  aCountdownTick,
  aLifecycleEvent,
  aStepStarted,
  aWorkoutFinished,
  aWorkoutPaused,
  aWorkoutResumed,
  aWorkoutStarted,
} from '@test/builders/session-event.builder';
import { aRepsWorkStep, aRestTimelineStep, aTimedWorkStep } from '@test/builders/timeline.builder';
import { FakeScreenKeepAwake } from '@test/fakes/fake-screen-keep-awake';
import { RecordingAudioCuePlayer } from '@test/fakes/recording-audio-cue-player';
import { RecordingHapticFeedback } from '@test/fakes/recording-haptic-feedback';
import { RecordingSpeechSynthesizer } from '@test/fakes/recording-speech-synthesizer';
import { at } from '@test/support/workout-engine';

import { createAudioCueSubscriber } from './audio-cue-subscriber';
import { createHapticCueSubscriber } from './haptic-cue-subscriber';
import { createKeepAwakeSubscriber } from './keep-awake-subscriber';
import type { SessionEvent } from '../session/session-events';
import { createVoiceCueSubscriber } from './voice-cue-subscriber';
import type { WorkoutEventSubscriber } from './workout-event-bus';

const pushups = aTimedWorkStep();
const rest = aRestTimelineStep();
const squats = aRepsWorkStep();

/** Every event kind once, in a plausible order (A6 cue table input). */
const ALL_EVENTS: readonly SessionEvent[] = [
  aWorkoutStarted(),
  aStepStarted(pushups, rest),
  aCountdownTick(3),
  {
    type: 'StepCompleted',
    at: at(0),
    stepIndex: 1,
    outcome: 'completed',
    activeDuration: pushups.duration,
  },
  aStepStarted(rest, squats, { stepIndex: 2 }),
  aWorkoutPaused(),
  aWorkoutResumed(),
  aWorkoutFinished('completed'),
  aWorkoutFinished('ended'),
  aLifecycleEvent('SessionBackgrounded'),
  aLifecycleEvent('SessionForegrounded'),
  aLifecycleEvent('SessionDisposed'),
];

/** Delivers `events` one after the other, like the bus; each must be handled `ok`. */
const deliverAll = (subscriber: WorkoutEventSubscriber, events = ALL_EVENTS): Promise<void> =>
  events.reduce<Promise<void>>(async (previous, event) => {
    await previous;
    expect(await subscriber.handle(event, { now: at(0) })).toEqual({ ok: true, value: undefined });
  }, Promise.resolve());

describe('AudioCueSubscriber (Observer)', () => {
  it('plays a short beep per 3-2-1 tick and a long beep per step start, nothing else', async () => {
    const player = new RecordingAudioCuePlayer();
    const subscriber = createAudioCueSubscriber(player);

    await deliverAll(subscriber);

    expect(subscriber.name).toBe('AudioCueSubscriber');
    expect(player.played).toEqual(['longBeep', 'shortBeep', 'longBeep']);
  });

  it('answers the port error', async () => {
    const subscriber = createAudioCueSubscriber(new RecordingAudioCuePlayer().failOn('play'));

    expect((await subscriber.handle(aCountdownTick(), { now: at(0) })).ok).toBe(false);
  });
});

describe('HapticCueSubscriber (Observer)', () => {
  it('vibrates light per tick, medium per step start and success on a completed workout', async () => {
    const haptics = new RecordingHapticFeedback();
    const subscriber = createHapticCueSubscriber(haptics);

    await deliverAll(subscriber);

    expect(subscriber.name).toBe('HapticCueSubscriber');
    expect(haptics.played).toEqual(['medium', 'light', 'medium', 'success']);
  });
});

describe('VoiceCueSubscriber (Observer)', () => {
  it('speaks the A6 texts and stops on background and dispose; no voice when ended early', async () => {
    const speech = new RecordingSpeechSynthesizer();
    const subscriber = createVoiceCueSubscriber(speech);

    await deliverAll(subscriber);

    expect(subscriber.name).toBe('VoiceCueSubscriber');
    expect(speech.spoken).toEqual([
      'Pushups, 40 seconds',
      'Rest. Next: Bodyweight Squat',
      'Paused',
      'Go',
      'Workout complete',
    ]);
    expect(speech.calls).toEqual(['speak', 'speak', 'speak', 'speak', 'speak', 'stop', 'stop']);
  });
});

describe('KeepAwakeSubscriber (Observer)', () => {
  it('keeps the screen on from start (also paused) until finished, background or dispose', async () => {
    const keepAwake = new FakeScreenKeepAwake();
    const subscriber = createKeepAwakeSubscriber(keepAwake);

    await deliverAll(subscriber, [aWorkoutStarted(), aWorkoutPaused()]);
    expect(keepAwake.isActive).toBe(true);

    await deliverAll(subscriber, [aLifecycleEvent('SessionBackgrounded')]);
    expect(keepAwake.isActive).toBe(false);

    await deliverAll(subscriber, [aLifecycleEvent('SessionForegrounded')]);
    expect(keepAwake.isActive).toBe(true);

    await deliverAll(subscriber, [aWorkoutFinished('ended'), aLifecycleEvent('SessionDisposed')]);
    expect(subscriber.name).toBe('KeepAwakeSubscriber');
    expect(keepAwake.calls).toEqual(['activate', 'release', 'activate', 'release', 'release']);
  });
});
