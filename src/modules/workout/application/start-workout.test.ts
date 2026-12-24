import type { RoutineNotReadyError } from '@modules/routines';
import { aQuickJournalHeader } from '@test/contracts/workout/journal-store.contract';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { routineIdOf } from '@test/builders/routine-ids';
import { aWorkoutPlan } from '@test/builders/workout-plan.builder';
import { FakeGetWorkoutPlan } from '@test/fakes/fake-get-workout-plan';
import { FakeScreenKeepAwake } from '@test/fakes/fake-screen-keep-awake';
import { RecordingAudioCuePlayer } from '@test/fakes/recording-audio-cue-player';
import { RecordingSpeechSynthesizer } from '@test/fakes/recording-speech-synthesizer';
import { StubLastSessionLookup } from '@test/fakes/stub-last-session-lookup';
import { aCompletedSetLog } from '@test/builders/set-log.builder';
import { flushPromises } from '@test/support/flush-promises';
import { unwrap } from '@test/support/unwrap';
import { aWorkoutSessionFixture } from '@test/support/workout-session-fixture';

import { domainError } from '@shared/domain/domain-error';

import { DEFAULT_PREFILL_CHAIN, LastSessionPrefill } from '../domain/set-log-prefill';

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
    readonly lastSession?: StubLastSessionLookup;
    readonly lockScreenCues?: boolean;
  } = {},
) {
  const keepAwake = options.keepAwake ?? new FakeScreenKeepAwake();
  const fixture = aWorkoutSessionFixture({
    cueSubscribers: [createKeepAwakeSubscriber(keepAwake)],
    lockScreenCues: options.lockScreenCues ?? false,
  });
  const plans = options.plans ?? new FakeGetWorkoutPlan([aWorkoutPlan().build()]);
  const audio = options.audio ?? new RecordingAudioCuePlayer();
  const speech = options.speech ?? new RecordingSpeechSynthesizer();
  const lastSession = options.lastSession ?? new StubLastSessionLookup();
  const startWorkout = createStartWorkout({
    ...fixture.dependencies,
    audioCuePlayer: audio,
    speechSynthesizer: speech,
    getWorkoutPlan: plans.getWorkoutPlan,
    slot: createWorkoutSlot(),
    lastSessionLookup: lastSession.lookup,
    prefillChain: [...DEFAULT_PREFILL_CHAIN, LastSessionPrefill],
  });
  return { fixture, plans, audio, speech, keepAwake, lastSession, startWorkout };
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
    const { startWorkout, fixture } = aStartWorkout();

    const [first, second] = await Promise.all([startWorkout(routine.id), startWorkout(routine.id)]);
    const third = await startWorkout(routine.id);
    unwrap(first).dispose();
    fixture.journal.clear(); // Discarded on the resume prompt.
    const afterDispose = await startWorkout(routine.id);

    expect(second.ok || second.error.code).toBe('workout.alreadyRunning');
    expect(third.ok || third.error.code).toBe('workout.alreadyRunning');
    expect(afterDispose.ok).toBe(true);
  });

  it('lets a remount whose first start is disposed on arrival take the slot, but keeps that journal (StrictMode, R2)', async () => {
    const { startWorkout, fixture } = aStartWorkout();
    const first = startWorkout(routine.id);
    // The first effect was already cleaned up: its session is disposed the moment it arrives.
    void first.then((result) => unwrap(result).dispose());

    const second = await startWorkout(routine.id);

    // Not `alreadyRunning`: the slot is free again; the begun workout stays resumable.
    expect(second).toMatchObject({ ok: false, error: { code: 'workout.unfinishedWorkout' } });
    expect(fixture.journal.hasJournal).toBe(true);
  });

  describe('an unfinished workout (R2)', () => {
    it('refuses while a journal exists and starts nothing, keeping that journal', async () => {
      const { startWorkout, plans, audio, fixture } = aStartWorkout();
      fixture.journal.begin(aQuickJournalHeader());

      const result = await startWorkout(routine.id);

      expect(result).toMatchObject({ ok: false, error: { code: 'workout.unfinishedWorkout' } });
      expect(plans.calls).toEqual([]);
      expect(audio.calls).toEqual([]);
      expect(unwrap(fixture.journal.load())?.header).toEqual(aQuickJournalHeader());
    });

    it('refuses while a corrupt journal exists (only Discard removes it)', async () => {
      const { startWorkout, fixture } = aStartWorkout();
      fixture.journal.corrupt('unknown version 9');

      expect(await startWorkout(routine.id)).toMatchObject({
        error: { code: 'workout.unfinishedWorkout' },
      });
    });

    it('passes a journal that cannot be read on, and frees the slot', async () => {
      const { startWorkout, fixture } = aStartWorkout();
      fixture.journal.failWith('disk');

      expect(await startWorkout(routine.id)).toMatchObject({
        error: { code: 'workout.journalStorage' },
      });
      fixture.journal.recover();
      expect((await startWorkout(routine.id)).ok).toBe(true);
    });
  });

  it('prepares a new start only after the previous disposal has landed (M1, ADR-006 D7)', async () => {
    const { startWorkout, audio, keepAwake, fixture } = aStartWorkout();
    const first = unwrap(await startWorkout(routine.id));
    await flushPromises();
    const resumeKeepAwake = keepAwake.hold('release');
    const resumeAudio = audio.hold('release');

    first.dispose();
    fixture.journal.clear(); // Discarded on the resume prompt.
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

  it.each([
    [true, 'on'],
    [false, 'off'],
  ] as const)(
    'starts with lock-screen cues %s → %s, as the setting reads (S4-13)',
    async (setting, shown) => {
      const { startWorkout } = aStartWorkout({ lockScreenCues: setting });

      const session = unwrap(await startWorkout(routine.id));

      expect(session.snapshot().backgroundCues).toBe(shown);
    },
  );

  it('starts with lock-screen cues off when the setting cannot be read', async () => {
    const { startWorkout, fixture } = aStartWorkout({ lockScreenCues: true });
    fixture.lockScreenCues.fail = true;

    expect(unwrap(await startWorkout(routine.id)).snapshot().backgroundCues).toBe('off');
  });

  describe('last-session prefill (S4-10, Q7)', () => {
    const timeline = planToTimeline(aWorkoutPlan().build());
    const firstWork = timeline.steps.find((step) => 'exercise' in step);
    if (firstWork === undefined || !('exercise' in firstWork)) throw new Error('A work step.');

    it('looks up the last session of the routine and its exercises once, before starting', async () => {
      const { startWorkout, lastSession } = aStartWorkout();

      unwrap(await startWorkout(routine.id));

      const exerciseIds = [
        ...new Set(
          timeline.steps.flatMap((step) => ('exercise' in step ? [step.exercise.id] : [])),
        ),
      ];
      expect(lastSession.queries).toEqual([{ routineId: routine.id, exerciseIds }]);
    });

    it('prefills a set from the same step of the last session', async () => {
      const last = aCompletedSetLog({ step: firstWork, values: { reps: 33 } });
      const lookup = new StubLastSessionLookup().answering({
        sameRoutine: [last],
        sameExercise: [],
      });
      const { startWorkout, fixture } = aStartWorkout({ lastSession: lookup });
      const session = unwrap(await startWorkout(routine.id));

      fixture.tickAfter(100);

      expect(session.snapshot().setLogs[0]?.log).toMatchObject({ values: { reps: 33 } });
    });

    it('starts without last-session prefill when the lookup fails, and logs it', async () => {
      const lookup = new StubLastSessionLookup().failingWith(domainError('history.storage', 'x'));
      const { startWorkout, fixture } = aStartWorkout({ lastSession: lookup });

      expect((await startWorkout(routine.id)).ok).toBe(true);
      expect(fixture.logger.entriesAt('warn')).toEqual([
        expect.objectContaining({
          message: 'The last session could not be read; sets are not prefilled from it.',
        }),
      ]);
    });
  });
});
