import { GetWorkoutPlanToken } from '@modules/routines/application/get-workout-plan';
import { AudioCuePlayerToken } from '@modules/workout/application/ports/audio-cue-player';
import { HapticFeedbackToken } from '@modules/workout/application/ports/haptic-feedback';
import { ScreenKeepAwakeToken } from '@modules/workout/application/ports/screen-keep-awake';
import { SpeechSynthesizerToken } from '@modules/workout/application/ports/speech-synthesizer';
import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  ResumeWorkoutToken,
  SaveInterruptedWorkoutToken,
} from '@modules/workout/application/resume/resume-workout';
import { StartQuickWorkoutToken } from '@modules/workout/application/quick/start-quick-workout';
import { StartWorkoutToken } from '@modules/workout/application/start-workout';
import { SessionRecorderToken } from '@modules/workout/application/ports/session-recorder';
import { LastSessionLookupToken } from '@modules/workout/application/ports/last-session-lookup';
import { JournalStoreToken } from '@modules/workout/application/ports/journal-store';
import { TickerToken } from '@modules/workout/application/ports/ticker';
import { WorkoutCueSubscribersToken } from '@modules/workout/application/cues/workout-event-bus';
import {
  PrefillChainToken,
  StepKindRegistryToken,
  TimerEngineToken,
} from '@modules/workout/application/workout-services';
import { DEFAULT_PREFILL_CHAIN, LastSessionPrefill } from '@modules/workout/domain/set-log-prefill';
import { ExpoAudioCuePlayer } from '@modules/workout/infrastructure/expo-audio-cue-player';
import { ExpoHapticFeedback } from '@modules/workout/infrastructure/expo-haptic-feedback';
import { ExpoScreenKeepAwake } from '@modules/workout/infrastructure/expo-screen-keep-awake';
import { ExpoSpeechSynthesizer } from '@modules/workout/infrastructure/expo-speech-synthesizer';
import { IntervalTicker } from '@modules/workout/infrastructure/interval-ticker';
import { AppLifecycleToken } from '@shared/application/app-lifecycle';
import { GetLockScreenCuesToken } from '@modules/settings';
import { ClockToken } from '@shared/application/clock';
import { NotificationSchedulerToken } from '@shared/application/notification-scheduler';
import { IdGeneratorToken } from '@shared/application/id-generator';
import { LoggerToken } from '@shared/application/logger';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { aWorkoutPlan } from '@test/builders/workout-plan.builder';
import { FakeAppLifecycle } from '@test/fakes/fake-app-lifecycle';
import { FakeClock } from '@test/fakes/fake-clock';
import { FakeGetWorkoutPlan } from '@test/fakes/fake-get-workout-plan';
import { FakeScreenKeepAwake } from '@test/fakes/fake-screen-keep-awake';
import { ManualTicker } from '@test/fakes/manual-ticker';
import { FakeLockScreenCues } from '@test/fakes/fake-lock-screen-cues';
import { FakeNotificationScheduler } from '@test/fakes/fake-notification-scheduler';
import { InMemoryJournalStore } from '@test/fakes/in-memory-journal-store';
import { StubLastSessionLookup } from '@test/fakes/stub-last-session-lookup';
import { RecordingSessionRecorder } from '@test/fakes/recording-session-recorder';
import { SequentialIdGenerator } from '@test/fakes/sequential-id-generator';
import { RecordingAudioCuePlayer } from '@test/fakes/recording-audio-cue-player';
import { RecordingHapticFeedback } from '@test/fakes/recording-haptic-feedback';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { RecordingSpeechSynthesizer } from '@test/fakes/recording-speech-synthesizer';
import { flushPromises } from '@test/support/flush-promises';
import { unwrap } from '@test/support/unwrap';

import { createContainer, type Container } from './container';
import { registerWorkout } from './workout-registrations';

jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

/** What the workout wiring expects from the rest of the composition root, as fakes. */
function createWorkoutContainer(logger = new RecordingLogger()): Container {
  return registerWorkout(
    createContainer()
      .register(ClockToken, () => new FakeClock())
      .register(LoggerToken, () => logger)
      .register(IdGeneratorToken, () => new SequentialIdGenerator('session'))
      .register(SessionRecorderToken, () => new RecordingSessionRecorder().record)
      .register(AppLifecycleToken, () => new FakeAppLifecycle())
      .register(
        GetWorkoutPlanToken,
        () => new FakeGetWorkoutPlan([aWorkoutPlan().build()]).getWorkoutPlan,
      ),
  );
}

/** The container with every native boundary replaced by a fake (as the S3-22 harness does). */
function withFakeOutputs(container: Container) {
  const outputs = {
    ticker: new ManualTicker(),
    audio: new RecordingAudioCuePlayer(),
    speech: new RecordingSpeechSynthesizer(),
    haptics: new RecordingHapticFeedback(),
    keepAwake: new FakeScreenKeepAwake(),
  };
  container
    .register(TickerToken, () => outputs.ticker)
    .register(AudioCuePlayerToken, () => outputs.audio)
    .register(SpeechSynthesizerToken, () => outputs.speech)
    .register(HapticFeedbackToken, () => outputs.haptics)
    .register(ScreenKeepAwakeToken, () => outputs.keepAwake)
    .register(JournalStoreToken, () => new InMemoryJournalStore())
    .register(LastSessionLookupToken, () => new StubLastSessionLookup().lookup)
    .register(NotificationSchedulerToken, () => new FakeNotificationScheduler(new FakeClock()))
    .register(GetLockScreenCuesToken, () => new FakeLockScreenCues().getLockScreenCues);
  return outputs;
}

describe('registerWorkout (S3-21)', () => {
  it('wires the Expo cue adapters and the interval ticker to their ports, constructible under Jest', () => {
    const container = createWorkoutContainer();

    expect(container.resolve(AudioCuePlayerToken)).toBeInstanceOf(ExpoAudioCuePlayer);
    expect(container.resolve(SpeechSynthesizerToken)).toBeInstanceOf(ExpoSpeechSynthesizer);
    expect(container.resolve(HapticFeedbackToken)).toBeInstanceOf(ExpoHapticFeedback);
    expect(container.resolve(ScreenKeepAwakeToken)).toBeInstanceOf(ExpoScreenKeepAwake);
    expect(container.resolve(TickerToken)).toBeInstanceOf(IntervalTicker);
  });

  it('builds the domain services once, the engine over the registry', () => {
    const container = createWorkoutContainer();

    expect(container.resolve(StepKindRegistryToken).strategyFor('rest').runningPhase).toBe('rest');
    expect(container.resolve(TimerEngineToken)).toBe(container.resolve(TimerEngineToken));
    expect(container.resolve(PrefillChainToken)).toEqual([
      ...DEFAULT_PREFILL_CHAIN,
      LastSessionPrefill,
    ]);
  });

  it('registers the four cue subscribers in order', () => {
    const subscribers = createWorkoutContainer().resolve(WorkoutCueSubscribersToken);

    expect(subscribers.map((subscriber) => subscriber.name)).toEqual([
      'AudioCueSubscriber',
      'VoiceCueSubscriber',
      'HapticCueSubscriber',
      'KeepAwakeSubscriber',
    ]);
  });

  it('offers the workout in progress for resuming, in the slot StartWorkout uses', async () => {
    const container = createWorkoutContainer();
    withFakeOutputs(container);
    expect(await container.resolve(FindResumableWorkoutToken)()).toEqual({ ok: true, value: null });

    const session = unwrap(await container.resolve(StartWorkoutToken)(aDemoRoutine().id));

    expect(unwrap(await container.resolve(FindResumableWorkoutToken)())).toMatchObject({
      kind: 'timed',
    });
    expect(await container.resolve(ResumeWorkoutToken)()).toMatchObject({
      error: { code: 'workout.alreadyRunning' },
    });
    session.dispose();
    unwrap(await container.resolve(DiscardWorkoutToken)());
    expect(await container.resolve(SaveInterruptedWorkoutToken)()).toMatchObject({
      error: { code: 'workout.noJournal' },
    });
  });

  it('starts a quick workout in the same one-workout slot (S4-15)', async () => {
    const container = createWorkoutContainer();
    withFakeOutputs(container);

    const quick = unwrap(await container.resolve(StartQuickWorkoutToken)());

    expect(quick.snapshot().phase).toBe('running');
    expect(await container.resolve(StartWorkoutToken)(aDemoRoutine().id)).toMatchObject({
      error: { code: 'workout.alreadyRunning' },
    });
  });

  it('starts a workout whose cues reach every output', async () => {
    const container = createWorkoutContainer();
    const outputs = withFakeOutputs(container);

    const session = unwrap(await container.resolve(StartWorkoutToken)(aDemoRoutine().id));
    await flushPromises();

    expect(session.snapshot().phase).toBe('countdown');
    expect(outputs.audio.calls).toEqual(['prepare', 'play']);
    expect(outputs.speech.spoken).toEqual(['Get ready. First: Pushups']);
    expect(outputs.haptics.played).toEqual(['medium']);
    expect(outputs.keepAwake.isActive).toBe(true);
    expect(outputs.ticker.isRunning).toBe(true);
  });

  it('isolates a failing cue output: it is logged once and the other cues still play', async () => {
    const logger = new RecordingLogger();
    const container = createWorkoutContainer(logger);
    const outputs = withFakeOutputs(container);
    outputs.speech.failOn('speak');

    unwrap(await container.resolve(StartWorkoutToken)(aDemoRoutine().id));
    await flushPromises();

    expect(logger.entriesAt('error')).toEqual([
      expect.objectContaining({
        message: 'A workout cue failed.',
        context: expect.objectContaining({ subscriber: 'VoiceCueSubscriber' }),
      }),
    ]);
    expect(outputs.haptics.played).toEqual(['medium']);
  });
});
