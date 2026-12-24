import { domainError } from '@shared/domain/domain-error';
import { RecordingSessionRecorder } from '@test/fakes/recording-session-recorder';
import { SequentialIdGenerator } from '@test/fakes/sequential-id-generator';
import { flushPromises } from '@test/support/flush-promises';
import { at } from '@test/support/workout-engine';
import {
  aSessionTimeline,
  aWorkoutSessionFixture,
  SESSION_STEPS,
} from '@test/support/workout-session-fixture';

const VALUES = { reps: 20, weight: null, distance: null, rpe: 8 };

describe('journaling the workout in progress (S4-09, ADR-007 §3)', () => {
  it('begins the journal with a new session id, the routine, the timeline and the start, then the start command', () => {
    const fixture = aWorkoutSessionFixture();

    fixture.start();

    expect(fixture.journal.load()).toEqual({
      ok: true,
      value: {
        header: {
          kind: 'timed',
          sessionId: 'session-1',
          routine: { id: 'demo', name: 'Demo circuit' },
          timeline: aSessionTimeline(),
          startedAt: at(0),
        },
        entries: [{ type: 'command', command: { command: { type: 'start' }, at: at(0) } }],
      },
    });
  });

  it('appends every accepted command before dispatch returns, and no rejected one', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.elapse(3);

    session.dispatch({ type: 'pause' });
    session.dispatch({ type: 'pause' });

    expect(fixture.journal.entries.slice(1)).toEqual([
      { type: 'command', command: { command: { type: 'pause' }, at: at(3) } },
    ]);
  });

  it('appends each set log the book creates, so a replay never depends on the prefill sources', () => {
    const fixture = aWorkoutSessionFixture();
    fixture.start();

    fixture.tickAfter(46);

    expect(fixture.journal.entries.filter(({ type }) => type === 'setLog')).toEqual([
      { type: 'setLog', log: expect.objectContaining({ status: 'completed' }) },
    ]);
  });

  it('appends a logged set with its values', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(45);

    session.logSet(SESSION_STEPS.pushupsSet1, VALUES);

    expect(fixture.journal.entries.at(-1)).toMatchObject({
      type: 'setLog',
      log: { origin: { stepIndex: SESSION_STEPS.pushupsSet1 }, values: VALUES },
    });
  });

  it('removes the journal once the record is saved', async () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();

    session.dispatch({ type: 'end' });
    await flushPromises();

    expect(fixture.journal.hasJournal).toBe(false);
  });

  it('keeps the journal when the save fails, so a retry is possible', async () => {
    const recorder = new RecordingSessionRecorder().failNext(domainError('history.storage', 'x'));
    const fixture = aWorkoutSessionFixture({ sessionRecorder: recorder });
    const session = fixture.start();

    session.dispatch({ type: 'end' });
    await flushPromises();

    expect(fixture.journal.hasJournal).toBe(true);
  });

  it('keeps the workout running when the journal cannot be written, with one notice', () => {
    const fixture = aWorkoutSessionFixture();
    fixture.journal.failWith('disk full');
    const session = fixture.start();

    fixture.elapse(2);
    session.dispatch({ type: 'pause' });

    expect(session.snapshot()).toMatchObject({ phase: 'paused', notices: ['progressNotSaved'] });
    expect(fixture.logger.entriesAt('warn')[0]).toMatchObject({
      message: 'The workout in progress could not be stored.',
      context: { code: 'workout.journalStorage' },
    });
  });
});

describe('a session restored from its journal (S4-09)', () => {
  it('continues from the replayed state at clock.now() without starting again', () => {
    const original = aWorkoutSessionFixture();
    original.start();
    original.elapse(3);
    const journal = original.journal;

    const fixture = aWorkoutSessionFixture({ journal });
    fixture.elapse(50);
    const session = fixture.resume();

    expect(session.snapshot()).toMatchObject({
      phase: 'rest',
      current: aSessionTimeline().steps[SESSION_STEPS.rest],
      logSheet: null,
    });
    expect(session.snapshot().setLogs.map(({ stepIndex }) => stepIndex)).toEqual([
      SESSION_STEPS.pushupsSet1,
    ]);
    expect(journal.entries.filter(({ type }) => type === 'command')).toHaveLength(1);
    expect(fixture.ticker.isRunning).toBe(true);
  });

  it('records the workout under the session id of the journal (R1)', () => {
    const original = aWorkoutSessionFixture();
    original.start();
    const fixture = aWorkoutSessionFixture({
      journal: original.journal,
      idGenerator: new SequentialIdGenerator('other'),
    });

    const session = fixture.resume();
    session.dispatch({ type: 'end' });

    expect(session.snapshot().record?.id).toBe('session-1');
  });
});
