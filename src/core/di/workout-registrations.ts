import { GetWorkoutPlanToken } from '@modules/routines/application/get-workout-plan';
import { AudioCuePlayerToken } from '@modules/workout/application/ports/audio-cue-player';
import { createAudioCueSubscriber } from '@modules/workout/application/cues/audio-cue-subscriber';
import { createHapticCueSubscriber } from '@modules/workout/application/cues/haptic-cue-subscriber';
import { HapticFeedbackToken } from '@modules/workout/application/ports/haptic-feedback';
import { createKeepAwakeSubscriber } from '@modules/workout/application/cues/keep-awake-subscriber';
import { ScreenKeepAwakeToken } from '@modules/workout/application/ports/screen-keep-awake';
import { SpeechSynthesizerToken } from '@modules/workout/application/ports/speech-synthesizer';
import {
  createDiscardWorkout,
  createFindResumableWorkout,
  createResumeWorkout,
} from '@modules/workout/application/resume/resume-use-cases';
import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  ResumeWorkoutToken,
  SaveInterruptedWorkoutToken,
} from '@modules/workout/application/resume/resume-workout';
import { createSaveInterruptedWorkout } from '@modules/workout/application/resume/save-interrupted-workout';
import type { WorkoutSessionDependencies } from '@modules/workout/application/session/workout-session';
import {
  createStartQuickWorkout,
  StartQuickWorkoutToken,
} from '@modules/workout/application/quick/start-quick-workout';
import { createStartWorkout, StartWorkoutToken } from '@modules/workout/application/start-workout';
import { createWorkoutSlot, WorkoutSlotToken } from '@modules/workout/application/workout-slot';
import {
  withErrorIsolation,
  withStaleEventFilter,
} from '@modules/workout/application/cues/subscriber-decorators';
import { SessionRecorderToken } from '@modules/workout/application/ports/session-recorder';
import { LastSessionLookupToken } from '@modules/workout/application/ports/last-session-lookup';
import { JournalStoreToken } from '@modules/workout/application/ports/journal-store';
import { TickerToken } from '@modules/workout/application/ports/ticker';
import { createVoiceCueSubscriber } from '@modules/workout/application/cues/voice-cue-subscriber';
import { WorkoutCueSubscribersToken } from '@modules/workout/application/cues/workout-event-bus';
import {
  PrefillChainToken,
  StepKindRegistryToken,
  TimerEngineToken,
} from '@modules/workout/application/workout-services';
import {
  DISPLAY_TICK_INTERVAL,
  STALE_CUE_THRESHOLD,
} from '@modules/workout/application/session/workout-timing';
import { DEFAULT_PREFILL_CHAIN, LastSessionPrefill } from '@modules/workout/domain/set-log-prefill';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from '@modules/workout/domain/step-kind';
import { createTimerEngine } from '@modules/workout/domain/timer-engine';
import { CUE_SOUND_ASSETS } from '@modules/workout/infrastructure/cue-sound-assets';
import { CUE_VOICE_LANGUAGE } from '@modules/workout/infrastructure/cue-voice-config';
import { ExpoAudioCuePlayer } from '@modules/workout/infrastructure/expo-audio-cue-player';
import { ExpoHapticFeedback } from '@modules/workout/infrastructure/expo-haptic-feedback';
import { ExpoScreenKeepAwake } from '@modules/workout/infrastructure/expo-screen-keep-awake';
import { ExpoSpeechSynthesizer } from '@modules/workout/infrastructure/expo-speech-synthesizer';
import { IntervalTicker } from '@modules/workout/infrastructure/interval-ticker';
import { SqliteJournalStore } from '@modules/workout/infrastructure/sqlite-journal-store';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { AppLifecycleToken } from '@shared/application/app-lifecycle';
import { GetLockScreenCuesToken } from '@modules/settings';
import { ClockToken } from '@shared/application/clock';
import { NotificationSchedulerToken } from '@shared/application/notification-scheduler';
import { IdGeneratorToken } from '@shared/application/id-generator';
import { LoggerToken } from '@shared/application/logger';

import type { Container, Resolver } from './container';

/**
 * Workout module wiring (Sprint 3, S3-21, ADR-006), part of the composition root: the four Expo
 * cue adapters and the interval ticker behind their ports, the domain services, the decorated cue
 * subscribers and `StartWorkout` (the only workout token presentation resolves). Expects
 * `ClockToken`, `IdGeneratorToken`, `LoggerToken`, `AppLifecycleToken`, the routines `GetWorkoutPlanToken` and `SessionRecorderToken` (bound by
 * `registerHistory`) from the
 * caller. Lazy singletons: no native module is touched before a workout starts.
 */
export function registerWorkout(container: Container): Container {
  return registerWorkoutUseCases(registerWorkoutServices(registerCueAdapters(container)));
}

/** Ports → Expo and SQLite adapters (**Adapter**); tests override these tokens with fakes. */
function registerCueAdapters(container: Container): Container {
  return container
    .register(AudioCuePlayerToken, () => new ExpoAudioCuePlayer(CUE_SOUND_ASSETS))
    .register(SpeechSynthesizerToken, () => new ExpoSpeechSynthesizer(CUE_VOICE_LANGUAGE))
    .register(HapticFeedbackToken, () => new ExpoHapticFeedback())
    .register(ScreenKeepAwakeToken, () => new ExpoScreenKeepAwake())
    .register(TickerToken, () => new IntervalTicker(DISPLAY_TICK_INTERVAL))
    .register(
      JournalStoreToken,
      (resolver) => new SqliteJournalStore(resolver.resolve(SqliteDatabaseToken)),
    );
}

/**
 * Each cue is its own **Observer** subscriber; every one is wrapped in the stale-event filter
 * (no catch-up cues, S3-15) and, outermost, in error isolation (a failing output is logged once
 * and never reaches the timer), the two **Decorators** of ADR-006 §T4.
 */
function cueSubscribers(resolver: Resolver) {
  const logger = resolver.resolve(LoggerToken);
  return Object.freeze(
    [
      createAudioCueSubscriber(resolver.resolve(AudioCuePlayerToken)),
      createVoiceCueSubscriber(resolver.resolve(SpeechSynthesizerToken)),
      createHapticCueSubscriber(resolver.resolve(HapticFeedbackToken)),
      createKeepAwakeSubscriber(resolver.resolve(ScreenKeepAwakeToken)),
    ]
      .map((subscriber) => withStaleEventFilter(subscriber, STALE_CUE_THRESHOLD))
      .map((subscriber) => withErrorIsolation(subscriber, logger)),
  );
}

function registerWorkoutServices(container: Container): Container {
  return (
    container
      .register(StepKindRegistryToken, () => createStepKindRegistry(BUILT_IN_STEP_KINDS))
      .register(TimerEngineToken, (resolver) =>
        createTimerEngine(resolver.resolve(StepKindRegistryToken)),
      )
      // Link 3 appended (S4-10, ADR-007 §4); the Sprint 3 links are unchanged.
      .register(PrefillChainToken, () => [...DEFAULT_PREFILL_CHAIN, LastSessionPrefill])
      .register(WorkoutSlotToken, () => createWorkoutSlot())
      .register(WorkoutCueSubscribersToken, cueSubscribers)
  );
}

/** Everything a session needs, shared by the use cases that create one. */
function sessionDependencies(resolver: Resolver): WorkoutSessionDependencies {
  return {
    clock: resolver.resolve(ClockToken),
    ticker: resolver.resolve(TickerToken),
    appLifecycle: resolver.resolve(AppLifecycleToken),
    engine: resolver.resolve(TimerEngineToken),
    registry: resolver.resolve(StepKindRegistryToken),
    prefillChain: resolver.resolve(PrefillChainToken),
    cueSubscribers: resolver.resolve(WorkoutCueSubscribersToken),
    audioCuePlayer: resolver.resolve(AudioCuePlayerToken),
    speechSynthesizer: resolver.resolve(SpeechSynthesizerToken),
    logger: resolver.resolve(LoggerToken),
    idGenerator: resolver.resolve(IdGeneratorToken),
    sessionRecorder: resolver.resolve(SessionRecorderToken),
    journal: resolver.resolve(JournalStoreToken),
    notificationScheduler: resolver.resolve(NotificationSchedulerToken),
    getLockScreenCues: resolver.resolve(GetLockScreenCuesToken),
  };
}

/** The use cases that take the one-workout slot share it (A2); quick (S4-15), resume (S4-09). */
function registerWorkoutUseCases(container: Container): Container {
  const withSlot = (resolver: Resolver) => ({
    ...sessionDependencies(resolver),
    slot: resolver.resolve(WorkoutSlotToken),
    lastSessionLookup: resolver.resolve(LastSessionLookupToken),
  });
  return container
    .register(StartWorkoutToken, (resolver) =>
      createStartWorkout({
        ...withSlot(resolver),
        getWorkoutPlan: resolver.resolve(GetWorkoutPlanToken),
      }),
    )
    .register(StartQuickWorkoutToken, (resolver) => createStartQuickWorkout(withSlot(resolver)))
    .register(FindResumableWorkoutToken, (resolver) =>
      createFindResumableWorkout(sessionDependencies(resolver)),
    )
    .register(ResumeWorkoutToken, (resolver) => createResumeWorkout(withSlot(resolver)))
    .register(DiscardWorkoutToken, (resolver) =>
      createDiscardWorkout(sessionDependencies(resolver)),
    )
    .register(SaveInterruptedWorkoutToken, (resolver) =>
      createSaveInterruptedWorkout(sessionDependencies(resolver)),
    );
}
