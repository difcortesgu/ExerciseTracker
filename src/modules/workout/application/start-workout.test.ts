import type { RoutineNotReadyError } from '@modules/routines';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { routineIdOf } from '@test/builders/routine-ids';
import { aWorkoutPlan } from '@test/builders/workout-plan.builder';
import { FakeGetWorkoutPlan } from '@test/fakes/fake-get-workout-plan';
import { FakeScreenKeepAwake } from '@test/fakes/fake-screen-keep-awake';
import { RecordingAudioCuePlayer } from '@test/fakes/recording-audio-cue-player';
import { RecordingSpeechSynthesizer } from '@test/fakes/recording-speech-synthesizer';
import { flushPromises } from '@test/support/flush-promises';
import { unwrap } from '@test/support/unwrap';
import { aWorkoutSessionFixture } from '@test/support/workout-session-fixture';

import { domainError } from '@shared/domain/domain-error';

import { createKeepAwakeSubscriber } from './cues/keep-awake-subscriber';
import { planToTimeline } from './plan-to-timeline';
import { createStartWorkout } from './start-workout';
import { createWorkoutSlot } from './workout-slot';

const routine = aDemoRoutine();

function aStartWorkout(
  options: {
    readonly plans?: FakeGetWorkoutPlan;
    readonly audio?: RecordingAudioCuePlayer;
    readonly speech?: RecordingSpeechSynthesizer;
    readonly keepAwake?: FakeScreenKeepAwake;
  } = {},
) {
  const keepAwake = options.keepAwake ?? new FakeScreenKeepAwake();
  const fixture = aWorkoutSessionFixture({
    cueSubscribers: [createKeepAwakeSubscriber(keepAwake)],
  });
  const plans = options.plans ?? new FakeGetWorkoutPlan([aWorkoutPlan().build()]);
  const audio = options.audio ?? new RecordingAudioCuePlayer();
  const speech = options.speech ?? new RecordingSpeechSynthesizer();
  const startWorkout = createStartWorkout({
    ...fixture.dependencies,
    audioCuePlayer: audio,
    speechSynthesizer: speech,
    getWorkoutPlan: plans.getWorkoutPlan,
    slot: createWorkoutSlot(),
  });
  return { fixture, plans, audio, speech, keepAwake, startWorkout };
}

describe('StartWorkout (S3-11, S3-16)', () => {
  it('loads the plan, prepares the cue outputs and starts the mapped timeline', async () => {
    const { startWorkout, plans, audio, speech, fixture } = aStartWorkout();
    const timeline = planToTimeline(aWorkoutPlan().build());

    const session = unwrap(await startWorkout(routine.id));

    expect(plans.calls).toEqual([routine.id]);
    expect(audio.calls).toEqual(['prepare']);
    expect(speech.calls).toEqual(['isAvailable']);
    expect(session.snapshot()).toMatchObject({
      routineName: routine.name,
      phase: 'countdown',
      current: timeline.steps[0],
      next: timeline.steps[1],
      notices: [],
    });
    expect(fixture.ticker.isRunning).toBe(true);
  });

  it('passes "Routine not found" through and starts nothing', async () => {
    const { startWorkout, audio, fixture } = aStartWorkout();
    const unknown = routineIdOf('unknown-routine');

    const result = await startWorkout(unknown);

    expect(result.ok || result.error.code).toBe('routines.notFound');
    expect(audio.calls).toEqual([]);
    expect(fixture.ticker.isRunning).toBe(false);
  });

  it('passes "not ready" through', async () => {
    const notReady: RoutineNotReadyError = {
      ...domainError('routines.notReady', 'The routine has problems.'),
      issues: [],
    };
    const plans = new FakeGetWorkoutPlan([aWorkoutPlan().build()]).failWith(notReady);
    const { startWorkout } = aStartWorkout({ plans });

    expect(await startWorkout(routine.id)).toEqual({ ok: false, error: notReady });
  });

  it('allows one workout at a time, also for starts in flight, until it is disposed (A2)', async () => {
    const { startWorkout } = aStartWorkout();

    const [first, second] = await Promise.all([startWorkout(routine.id), startWorkout(routine.id)]);
    const third = await startWorkout(routine.id);
    unwrap(first).dispose();
    const afterDispose = await startWorkout(routine.id);

    expect(second.ok || second.error.code).toBe('workout.alreadyRunning');
    expect(third.ok || third.error.code).toBe('workout.alreadyRunning');
    expect(afterDispose.ok).toBe(true);
  });

  it('lets a remount start again when the first start is disposed as soon as it resolves (StrictMode)', async () => {
    const { startWorkout } = aStartWorkout();
    const first = startWorkout(routine.id);
    // The first effect was already cleaned up: its session is disposed the moment it arrives.
    void first.then((result) => unwrap(result).dispose());

    const second = await startWorkout(routine.id);

    expect(second.ok).toBe(true);
  });

  it('prepares a new start only after the previous disposal has landed (M1, ADR-006 D7)', async () => {
    const { startWorkout, audio, keepAwake } = aStartWorkout();
    const first = unwrap(await startWorkout(routine.id));
    await flushPromises();
    const resumeKeepAwake = keepAwake.hold('release');
    const resumeAudio = audio.hold('release');

    first.dispose();
    const second = startWorkout(routine.id);
    await flushPromises();
    resumeKeepAwake();
    await flushPromises();
    resumeAudio();
    unwrap(await second);
    await flushPromises();

    expect(audio.calls).toEqual(['prepare', 'release', 'prepare']);
    expect(keepAwake.calls).toEqual(['activate', 'release', 'activate']);
    expect(keepAwake.isActive).toBe(true);
  });

  it('frees the slot when the plan could not be loaded', async () => {
    const { startWorkout } = aStartWorkout();
    await startWorkout(routineIdOf('unknown-routine'));

    expect((await startWorkout(routine.id)).ok).toBe(true);
  });

  it('starts with "voice unavailable" when no voice is installed', async () => {
    const { startWorkout, fixture } = aStartWorkout({
      speech: new RecordingSpeechSynthesizer({ available: false }),
    });

    const session = unwrap(await startWorkout(routine.id));

    expect(session.snapshot().notices).toEqual(['voiceUnavailable']);
    expect(fixture.logger.entries).toEqual([]);
  });

  it('starts with both notices and logs why when the outputs fail to prepare', async () => {
    const { startWorkout, fixture } = aStartWorkout({
      audio: new RecordingAudioCuePlayer().failOn('prepare'),
      speech: new RecordingSpeechSynthesizer().failOn('isAvailable'),
    });

    const session = unwrap(await startWorkout(routine.id));

    expect(session.snapshot().notices).toEqual(['soundUnavailable', 'voiceUnavailable']);
    expect(fixture.logger.entriesAt('warn').map((entry) => entry.message)).toEqual([
      'The workout sounds could not be prepared.',
      'The voice cue availability could not be checked.',
    ]);
  });
});
