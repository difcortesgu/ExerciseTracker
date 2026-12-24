import type { AudioCuePlayer } from '@modules/workout/application/ports/audio-cue-player';
import { createWorkoutSession } from '@modules/workout/application/session/create-workout-session';
import type { WorkoutEventSubscriber } from '@modules/workout/application/cues/workout-event-bus';
import type {
  WorkoutSession,
  WorkoutSessionDependencies,
} from '@modules/workout/application/session/workout-session';
import type { BackgroundCuesStatus } from '@modules/workout/application/session/background-cues';
import type { WorkoutNotice } from '@modules/workout/application/session/workout-snapshot';
import {
  DEFAULT_PREFILL_CHAIN,
  type PrefillStrategy,
} from '@modules/workout/domain/set-log-prefill';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from '@modules/workout/domain/step-kind';
import { createTimerEngine } from '@modules/workout/domain/timer-engine';
import { EMPTY_LAST_SESSION } from '@modules/workout/domain/last-session-logs';
import type { Timeline } from '@modules/workout/domain/timeline';
import type { GetLockScreenCues, LockScreenCuesState } from '@modules/settings';
import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { replayTimedJournal } from '@modules/workout/application/resume/replay-timed-journal';
import type { IdGenerator } from '@shared/application/id-generator';

import { seconds } from '../builders/builder-support';
import { unwrap } from './unwrap';
import { aDemoRoutine } from '../builders/demo-routine';
import {
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimeline,
  aTimelineExercise,
} from '../builders/timeline.builder';
import { FakeAppLifecycle } from '../fakes/fake-app-lifecycle';
import { FakeClock } from '../fakes/fake-clock';
import { ManualTicker } from '../fakes/manual-ticker';
import { RecordingAudioCuePlayer } from '../fakes/recording-audio-cue-player';
import { RecordingEventSubscriber } from '../fakes/recording-event-subscriber';
import { RecordingLogger } from '../fakes/recording-logger';
import { FakeNotificationScheduler } from '../fakes/fake-notification-scheduler';
import { InMemoryJournalStore } from '../fakes/in-memory-journal-store';
import { RecordingSessionRecorder } from '../fakes/recording-session-recorder';
import { RecordingSpeechSynthesizer } from '../fakes/recording-speech-synthesizer';
import { SequentialIdGenerator } from '../fakes/sequential-id-generator';

const effectiveLockScreenCuesOf = (on: boolean): LockScreenCuesState => ({
  on,
  stored: on,
  permission: on ? 'granted' : 'denied',
});

/** Indices of `aSessionTimeline()`. */
export const SESSION_STEPS = Object.freeze({
  countdown: 0,
  pushupsSet1: 1,
  rest: 2,
  pushupsSet2: 3,
  squats: 4,
  lastRest: 5,
});

/**
 * Get ready 5 s (0–5) · Pushups set 1/2 40 s (5–45) · Rest 20 s after the set (45–65) · Pushups
 * set 2/2 40 s (65–105) · Squats 12 reps, waits for Done (from 105) · Rest 10 s.
 */
export function aSessionTimeline(): Timeline {
  const pushups = { exerciseStepId: 'pushups-step' };
  return aTimeline(
    aTimedWorkStep({ ...pushups, set: { number: 1, of: 2 } }),
    aRestTimelineStep({ restOrigin: 'afterSet', seconds: 20 }),
    aTimedWorkStep({ ...pushups, set: { number: 2, of: 2 } }),
    aRepsWorkStep({
      exercise: aTimelineExercise('squats', 'Squats', ['reps', 'weight']),
      exerciseStepId: 'squats-step',
    }),
    aRestTimelineStep({ seconds: 10 }),
  );
}

interface FixtureOptions {
  readonly timeline?: Timeline;
  readonly notices?: readonly WorkoutNotice[];
  readonly backgroundCues?: BackgroundCuesStatus;
  readonly idGenerator?: IdGenerator;
  readonly sessionRecorder?: RecordingSessionRecorder;
  /** The journal to write to (and to resume from with `resume()`). */
  readonly journal?: InMemoryJournalStore;
  /** The stored Lock-screen cues choice the session re-reads on return (granted when on). */
  readonly lockScreenCues?: boolean;
  readonly cueSubscribers?: readonly WorkoutEventSubscriber[];
  readonly prefillChain?: readonly PrefillStrategy[];
  /** Replaces the recording `audio` as the session's sound output. */
  readonly audioCuePlayer?: AudioCuePlayer;
}

/**
 * A real workout session (S3-11, S3-15) over fakes only: `FakeClock` (starts at T0, see
 * `test/support/workout-engine` `at`), `ManualTicker`, `FakeAppLifecycle`, a recording cue
 * subscriber and recording outputs. `start()` creates the session at the clock's instant.
 */
export function aWorkoutSessionFixture(options: FixtureOptions = {}) {
  const clock = new FakeClock();
  const ticker = new ManualTicker();
  const lifecycle = new FakeAppLifecycle();
  const logger = new RecordingLogger();
  const audio = new RecordingAudioCuePlayer();
  const speech = new RecordingSpeechSynthesizer();
  const cues = new RecordingEventSubscriber('Cues');
  const recorder = options.sessionRecorder ?? new RecordingSessionRecorder();
  const journal = options.journal ?? new InMemoryJournalStore();
  const scheduler = new FakeNotificationScheduler(clock);
  /** What `GetLockScreenCues` answers; tests flip `on` or make it `fail`. */
  const lockScreenCues = { on: options.lockScreenCues ?? false, fail: false };
  const getLockScreenCues: GetLockScreenCues = () =>
    Promise.resolve(
      lockScreenCues.fail
        ? err(domainError('settings.storageFailed', 'The settings could not be read.'))
        : ok(effectiveLockScreenCuesOf(lockScreenCues.on)),
    );
  const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
  const dependencies: WorkoutSessionDependencies = {
    clock,
    ticker,
    appLifecycle: lifecycle,
    engine: createTimerEngine(registry),
    registry,
    prefillChain: options.prefillChain ?? DEFAULT_PREFILL_CHAIN,
    cueSubscribers: options.cueSubscribers ?? [cues],
    audioCuePlayer: options.audioCuePlayer ?? audio,
    speechSynthesizer: speech,
    logger,
    idGenerator: options.idGenerator ?? new SequentialIdGenerator('session'),
    sessionRecorder: recorder.record,
    journal,
    notificationScheduler: scheduler,
    getLockScreenCues,
  };
  let disposals: readonly Promise<void>[] = [];

  const onDispose = (settled: Promise<void>) => {
    disposals = [...disposals, settled];
  };
  const routine = { id: aDemoRoutine().id, name: aDemoRoutine().name };

  const start = (): WorkoutSession =>
    createWorkoutSession(dependencies, {
      routine,
      timeline: options.timeline ?? aSessionTimeline(),
      notices: options.notices ?? [],
      backgroundCues: options.backgroundCues ?? 'off',
      lastSession: EMPTY_LAST_SESSION,
      restored: null,
      onDispose,
    });

  /** A session restored from `journal` (a timed journal must be there) at the clock's instant. */
  const resume = (): WorkoutSession => {
    const stored = unwrap(journal.load());
    if (stored?.header.kind !== 'timed') throw new Error('The fixture has no timed journal.');
    return createWorkoutSession(dependencies, {
      routine: stored.header.routine,
      timeline: stored.header.timeline,
      notices: options.notices ?? [],
      backgroundCues: options.backgroundCues ?? 'off',
      lastSession: EMPTY_LAST_SESSION,
      restored: unwrap(
        replayTimedJournal(
          { ...dependencies, lastSession: EMPTY_LAST_SESSION },
          stored.header,
          stored.entries,
        ),
      ),
      onDispose,
    });
  };

  return {
    clock,
    ticker,
    lifecycle,
    logger,
    audio,
    speech,
    cues,
    recorder,
    journal,
    scheduler,
    lockScreenCues,
    dependencies,
    resume,
    start,
    get disposals() {
      return disposals.length;
    },
    /** What the last `onDispose` was handed: settles once the disposal deliveries have landed. */
    get disposalSettled(): Promise<void> | undefined {
      return disposals.at(-1);
    },
    /** Lets `amount` seconds pass on the clock (no tick). */
    elapse(amount: number): void {
      clock.advanceBy(seconds(amount));
    },
    /** Lets `amount` seconds pass, then ticks once. */
    tickAfter(amount: number): void {
      clock.advanceBy(seconds(amount));
      ticker.tick();
    },
  };
}
