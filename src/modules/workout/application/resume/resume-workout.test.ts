import { domainError } from '@shared/domain/domain-error';
import { seconds } from '@test/builders/builder-support';
import { aSkippedSetLog } from '@test/builders/set-log.builder';
import {
  aQuickJournalHeader,
  aTimedJournalHeader,
} from '@test/contracts/workout/journal-store.contract';
import { InMemoryJournalStore } from '@test/fakes/in-memory-journal-store';
import { RecordingSessionRecorder } from '@test/fakes/recording-session-recorder';
import { StubLastSessionLookup } from '@test/fakes/stub-last-session-lookup';
import { flushPromises } from '@test/support/flush-promises';
import { unwrap } from '@test/support/unwrap';
import { at } from '@test/support/workout-engine';
import { aWorkoutSessionFixture, SESSION_STEPS } from '@test/support/workout-session-fixture';

import { RESUME_LIMIT } from '../../domain/workout-constants';
import { createWorkoutSlot } from '../workout-slot';

import {
  createDiscardWorkout,
  createFindResumableWorkout,
  createResumeWorkout,
  lastJournaledInstant,
} from './resume-use-cases';
import { createSaveInterruptedWorkout } from './save-interrupted-workout';

const TWELVE_HOURS = 12 * 60 * 60;

/** A workout started at T0 and killed after `runSeconds` (its journal stays), then `later` s. */
function aKilledWorkout(runSeconds = 3) {
  const original = aWorkoutSessionFixture();
  const session = original.start();
  original.elapse(runSeconds);
  session.dispatch({ type: 'pause' });
  const recorder = new RecordingSessionRecorder();
  const fixture = aWorkoutSessionFixture({ journal: original.journal, sessionRecorder: recorder });
  const slot = createWorkoutSlot();
  const deps = {
    ...fixture.dependencies,
    slot,
    lastSessionLookup: new StubLastSessionLookup().lookup,
  };
  return {
    fixture,
    recorder,
    slot,
    journal: original.journal,
    find: createFindResumableWorkout(deps),
    resume: createResumeWorkout(deps),
    discard: createDiscardWorkout(deps),
    saveInterrupted: createSaveInterruptedWorkout(deps),
  };
}

describe('FindResumableWorkout (S4-09, Q6)', () => {
  it('finds nothing without a journal, and cancels notifications left over from a crash', async () => {
    const { find, journal, fixture } = aKilledWorkout();
    journal.clear();

    expect(await find()).toEqual({ ok: true, value: null });
    expect(fixture.scheduler.calls).toEqual(['cancelAll']);
  });

  it('reports the routine, the start and the time that kept running', async () => {
    const { find, fixture } = aKilledWorkout();
    fixture.elapse(600);

    expect(unwrap(await find())).toEqual({
      kind: 'timed',
      routineName: 'Demo circuit',
      startedAt: at(0),
      elapsed: seconds(600),
      stale: false,
    });
  });

  it('marks a journal older than RESUME_LIMIT as stale', async () => {
    const { find, fixture } = aKilledWorkout();
    fixture.elapse(TWELVE_HOURS + 1);

    expect(unwrap(await find())).toMatchObject({ stale: true });
    expect(RESUME_LIMIT).toEqual(seconds(TWELVE_HOURS));
  });

  it('reports a quick workout without a routine name', async () => {
    const journal = new InMemoryJournalStore();
    journal.begin(aQuickJournalHeader());
    const fixture = aWorkoutSessionFixture({ journal });

    const found = await createFindResumableWorkout(fixture.dependencies)();

    expect(unwrap(found)).toMatchObject({ kind: 'quick', routineName: null });
  });

  it('passes a corrupt or unreadable journal on, logged', async () => {
    const { find, journal, fixture } = aKilledWorkout();
    journal.corrupt('unknown version 9');

    expect(await find()).toMatchObject({ ok: false, error: { code: 'workout.journalCorrupt' } });
    expect(fixture.logger.entriesAt('warn')).toHaveLength(1);
  });
});

describe('ResumeWorkout (S4-09)', () => {
  it('rebuilds the session at clock.now(), as if the app had never died', async () => {
    const { resume, fixture } = aKilledWorkout();
    fixture.elapse(60);

    const resumed = unwrap(await resume());

    expect(resumed.kind).toBe('timed');
    expect(resumed.session.snapshot()).toMatchObject({
      routineName: 'Demo circuit',
      phase: 'paused',
    });
    expect(fixture.audio.calls).toEqual(['prepare']);
  });

  it('cancels the notifications planned before the kill and reads the setting', async () => {
    const { resume, fixture } = aKilledWorkout();
    fixture.lockScreenCues.on = true;

    const resumed = unwrap(await resume());
    await flushPromises();

    expect(fixture.scheduler.calls).toEqual(['cancelAll']);
    expect(resumed.kind === 'timed' && resumed.session.snapshot().backgroundCues).toBe('on');
  });

  it('takes the one-workout slot', async () => {
    const { resume, slot } = aKilledWorkout();
    unwrap(await resume());

    const second = await slot.take(() => Promise.resolve({ ok: true, value: 1 }));

    expect(second).toMatchObject({ ok: false, error: { code: 'workout.alreadyRunning' } });
  });

  it('refuses without a journal or with a stale one', async () => {
    const missing = aKilledWorkout();
    missing.journal.clear();
    const stale = aKilledWorkout();
    stale.fixture.elapse(TWELVE_HOURS + 1);

    expect(await missing.resume()).toMatchObject({ error: { code: 'workout.noJournal' } });
    expect(await stale.resume()).toMatchObject({ error: { code: 'workout.journalStale' } });
  });

  it.each([
    [
      'commands that cannot be replayed',
      (journal: InMemoryJournalStore) =>
        journal.append({ type: 'command', command: { command: { type: 'pause' }, at: at(4) } }),
    ],
    ['an unreadable journal', (journal: InMemoryJournalStore) => journal.corrupt('bad')],
  ])('refuses %s as corrupt, for resuming and for saving', async (_case, spoil) => {
    const { resume, saveInterrupted, journal } = aKilledWorkout();
    spoil(journal);

    expect(await resume()).toMatchObject({ error: { code: 'workout.journalCorrupt' } });
    expect(await saveInterrupted()).toMatchObject({ error: { code: 'workout.journalCorrupt' } });
  });
});

describe('a quick workout journal before S4-15', () => {
  it('can be neither resumed nor saved yet', async () => {
    const journal = new InMemoryJournalStore();
    journal.begin(aQuickJournalHeader());
    const fixture = aWorkoutSessionFixture({ journal });
    const deps = {
      ...fixture.dependencies,
      slot: createWorkoutSlot(),
      lastSessionLookup: new StubLastSessionLookup().lookup,
    };

    expect(await createResumeWorkout(deps)()).toMatchObject({
      error: { code: 'workout.journalCorrupt' },
    });
    expect(await createSaveInterruptedWorkout(deps)()).toMatchObject({
      error: { code: 'workout.journalCorrupt' },
    });
  });
});

describe('lastJournaledInstant (S4-09)', () => {
  it('is the latest instant of any entry, or the start when there is none', () => {
    const header = aQuickJournalHeader();

    expect(lastJournaledInstant({ header, entries: [] })).toBe(header.startedAt);
    expect(
      lastJournaledInstant({
        header,
        entries: [
          { type: 'setLog', log: aSkippedSetLog({ completedAt: at(40) }) },
          { type: 'quickFinished', reason: 'completed', at: at(30) },
        ],
      }),
    ).toBe(at(40));
  });
});

describe('DiscardWorkout (S4-09)', () => {
  it('removes the journal and cancels pending notifications', async () => {
    const { discard, journal, fixture } = aKilledWorkout();

    unwrap(await discard());

    expect(journal.hasJournal).toBe(false);
    expect(fixture.scheduler.calls).toEqual(['cancelAll']);
  });

  it('passes a storage failure on, and logs a failed cancel', async () => {
    const { discard, journal, fixture } = aKilledWorkout();
    journal.failWith('disk');
    fixture.scheduler.failNext('cancelAll');

    expect(await discard()).toMatchObject({ error: { code: 'workout.journalStorage' } });
    expect(fixture.logger.entriesAt('warn').map(({ message }) => message)).toContain(
      'The lock-screen cues could not be cancelled.',
    );
  });
});

describe('SaveInterruptedWorkout (S4-09, Q6)', () => {
  it('saves the stale workout as ended early at its last journaled instant, then clears it', async () => {
    const { saveInterrupted, fixture, recorder, journal } = aKilledWorkout(50);
    fixture.elapse(TWELVE_HOURS + 1);

    const id = unwrap(await saveInterrupted());

    const [record] = recorder.saved;
    expect(record).toMatchObject({ id, endReason: 'ended', endedAt: at(50) });
    expect(record?.setLogs.map(({ origin }) => origin.stepIndex)).toEqual([
      SESSION_STEPS.pushupsSet1,
    ]);
    expect(journal.hasJournal).toBe(false);
  });

  it('keeps the journal when the save fails', async () => {
    const { saveInterrupted, recorder, journal } = aKilledWorkout();
    recorder.failNext(domainError('history.storage', 'Disk full.'));

    const result = await saveInterrupted();

    expect(result).toMatchObject({
      error: { code: 'workout.sessionSaveFailed', details: { cause: 'history.storage' } },
    });
    expect(journal.hasJournal).toBe(true);
  });

  it('keeps a workout that already finished as it ended', async () => {
    const { saveInterrupted, journal, recorder } = aKilledWorkout();
    journal.append({ type: 'command', command: { command: { type: 'end' }, at: at(5) } });

    unwrap(await saveInterrupted());

    expect(recorder.saved[0]).toMatchObject({ endReason: 'ended', endedAt: at(5) });
  });

  it('reports a journal that never started as corrupt', async () => {
    const { saveInterrupted, journal } = aKilledWorkout();
    journal.begin(aTimedJournalHeader());

    expect(await saveInterrupted()).toMatchObject({ error: { code: 'workout.journalCorrupt' } });
  });

  it('refuses without a journal and passes a corrupt one on', async () => {
    const missing = aKilledWorkout();
    missing.journal.clear();
    const corrupt = aKilledWorkout();
    corrupt.journal.corrupt('bad');

    expect(await missing.saveInterrupted()).toMatchObject({ error: { code: 'workout.noJournal' } });
    expect(await corrupt.saveInterrupted()).toMatchObject({
      error: { code: 'workout.journalCorrupt' },
    });
    await flushPromises();
  });
});
