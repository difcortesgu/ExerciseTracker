import { Slot } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';

import { registerWorkout } from '@core/di/workout-registrations';
import { AppStack } from '@core/presentation';
import { GetExerciseReferencesToken } from '@modules/exercises';
import { GetWorkoutPlanToken } from '@modules/routines';
import { createGetWorkoutPlan } from '@modules/routines/application/get-workout-plan';
import { HistoryScreen, SessionDetailScreen } from '@modules/history';
import {
  QuickWorkoutScreen,
  ResumedWorkoutScreen,
  WorkoutPlayerScreen,
  WorkoutScreen,
} from '@modules/workout';
import { registerHistory } from '@core/di/history-registrations';
import { SessionRepositoryToken } from '@modules/history/application/session-repository';
import { FakeLockScreenCues } from '@test/fakes/fake-lock-screen-cues';
import { FakeNotificationScheduler } from '@test/fakes/fake-notification-scheduler';
import { InMemoryJournalStore } from '@test/fakes/in-memory-journal-store';
import { InMemorySessionRepository } from '@test/fakes/in-memory-session-repository';
import { AudioCuePlayerToken } from '@modules/workout/application/ports/audio-cue-player';
import { HapticFeedbackToken } from '@modules/workout/application/ports/haptic-feedback';
import { ScreenKeepAwakeToken } from '@modules/workout/application/ports/screen-keep-awake';
import { SpeechSynthesizerToken } from '@modules/workout/application/ports/speech-synthesizer';
import { JournalStoreToken } from '@modules/workout/application/ports/journal-store';
import { TickerToken } from '@modules/workout/application/ports/ticker';
import { SetLockScreenCuesToken } from '@modules/settings/application/set-lock-screen-cues';
import { GetLockScreenCuesToken } from '@modules/settings';
import { ClockToken } from '@shared/application/clock';
import { NotificationSchedulerToken } from '@shared/application/notification-scheduler';
import { AppLifecycleToken } from '@shared/application/app-lifecycle';
import { IdGeneratorToken } from '@shared/application/id-generator';
import { LoggerToken } from '@shared/application/logger';
import { durationFromSeconds } from '@shared/domain/duration';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { FakeAppLifecycle } from '@test/fakes/fake-app-lifecycle';
import { FakeScreenKeepAwake } from '@test/fakes/fake-screen-keep-awake';
import { ManualTicker } from '@test/fakes/manual-ticker';
import { SequentialIdGenerator } from '@test/fakes/sequential-id-generator';
import { RecordingAudioCuePlayer } from '@test/fakes/recording-audio-cue-player';
import { RecordingHapticFeedback } from '@test/fakes/recording-haptic-feedback';
import { RecordingSpeechSynthesizer } from '@test/fakes/recording-speech-synthesizer';

import {
  libraryExercise,
  PUSHUPS,
  routineHarness,
  withRoutineContainer,
} from './routine-app-harness';
import { unwrap } from './unwrap';

/** Library of the workout demo (S3-22): Pushups track reps, Squats track weight and reps. */
export const SQUATS = libraryExercise(DEMO_EXERCISES.squats, 'Squats', ['reps', 'weight']);

/** One display tick, as the real interval ticker fires (`DISPLAY_TICK_INTERVAL`, 250 ms). */
const TICK_MILLISECONDS = 250;
const MILLISECONDS_PER_SECOND = 1000;

/**
 * Harness of the workout acceptance test (S3-22): the real routines use cases, plan, session and
 * cues over in-memory fakes, a manual ticker and `FakeClock`. Time only moves through
 * `runUntil` / `runFor`, one display tick at a time, so cues are never stale.
 */
export async function workoutHarness() {
  const routines = routineHarness({ library: [PUSHUPS, SQUATS] });
  const { container, clock, store, logger } = routines;
  const ticker = new ManualTicker();
  const lifecycle = new FakeAppLifecycle();
  const audio = new RecordingAudioCuePlayer();
  const speech = new RecordingSpeechSynthesizer();
  const haptics = new RecordingHapticFeedback();
  const keepAwake = new FakeScreenKeepAwake();

  container
    .register(ClockToken, () => clock)
    .register(LoggerToken, () => logger)
    .register(IdGeneratorToken, () => new SequentialIdGenerator('session'))
    .register(GetWorkoutPlanToken, (resolver) =>
      createGetWorkoutPlan({
        reader: store,
        getExerciseReferences: resolver.resolve(GetExerciseReferencesToken),
        logger,
      }),
    );
  const sessions = new InMemorySessionRepository();
  const journal = new InMemoryJournalStore();
  const notifications = new FakeNotificationScheduler(clock);
  const lockScreenCues = new FakeLockScreenCues();
  registerHistory(container).register(SessionRepositoryToken, () => sessions);
  registerWorkout(container)
    .register(JournalStoreToken, () => journal)
    .register(NotificationSchedulerToken, () => notifications)
    .register(GetLockScreenCuesToken, () => lockScreenCues.getLockScreenCues)
    .register(SetLockScreenCuesToken, () => lockScreenCues.setLockScreenCues)
    .register(TickerToken, () => ticker)
    .register(AppLifecycleToken, () => lifecycle)
    .register(AudioCuePlayerToken, () => audio)
    .register(SpeechSynthesizerToken, () => speech)
    .register(HapticFeedbackToken, () => haptics)
    .register(ScreenKeepAwakeToken, () => keepAwake);

  await store.save(aDemoRoutine(), clock.now());
  const origin = clock.now();
  const elapsedSeconds = () => (clock.now() - origin) / MILLISECONDS_PER_SECOND;

  /** Moves time forward in display ticks, each followed by the ticker (like the device). */
  const runFor = async (seconds: number) => {
    const ticks = Math.round((seconds * MILLISECONDS_PER_SECOND) / TICK_MILLISECONDS);
    await act(async () => {
      for (let tick = 0; tick < ticks; tick += 1) {
        clock.advanceBy(unwrap(durationFromSeconds(TICK_MILLISECONDS / MILLISECONDS_PER_SECOND)));
        ticker.tick();
      }
    });
  };

  return {
    container,
    clock,
    sessions,
    journal,
    notifications,
    lockScreenCues,
    ticker,
    lifecycle,
    audio,
    speech,
    haptics,
    keepAwake,
    elapsedSeconds,
    runFor,
    /** Runs until `seconds` after the start of the test clock. */
    runUntil: (seconds: number) => runFor(seconds - elapsedSeconds()),
    /** The app is in the background for `seconds` (no ticks), then comes back. */
    awayFor: async (seconds: number) => {
      await act(async () => {
        lifecycle.moveTo('background');
        clock.advanceBy(unwrap(durationFromSeconds(seconds)));
        lifecycle.moveTo('active');
      });
    },
    cues: () => ({
      spoken: [...speech.spoken],
      sounds: [...audio.played],
      haptics: [...haptics.played],
    }),
  };
}

export type WorkoutHarness = Awaited<ReturnType<typeof workoutHarness>>;

/** The production navigation: root stack, Workout and History tabs underneath, the player and the session detail on top. */
export async function renderWorkoutApp(harness: WorkoutHarness, initialUrl = '/') {
  return renderRouter(
    {
      _layout: AppStack,
      '(tabs)/_layout': () => <Slot />,
      '(tabs)/index': WorkoutScreen,
      '(tabs)/history': HistoryScreen,
      'workout/quick': QuickWorkoutScreen,
      'workout/resume': ResumedWorkoutScreen,
      'workout/[routineId]': WorkoutPlayerScreen,
      'history/[sessionId]': SessionDetailScreen,
    },
    { initialUrl, wrapper: withRoutineContainer(harness.container) },
  );
}
