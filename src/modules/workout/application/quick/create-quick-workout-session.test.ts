import { domainError } from '@shared/domain/domain-error';
import { seconds } from '@test/builders/builder-support';
import { anAdHocSetLog } from '@test/builders/set-log.builder';
import { aTimelineExercise } from '@test/builders/timeline.builder';
import { RecordingSessionRecorder } from '@test/fakes/recording-session-recorder';
import { SequentialIdGenerator } from '@test/fakes/sequential-id-generator';
import { StubLastSessionLookup } from '@test/fakes/stub-last-session-lookup';
import { flushPromises } from '@test/support/flush-promises';
import { aQuickWorkoutFixture } from '@test/support/quick-workout-fixture';
import { unwrap, unwrapErr } from '@test/support/unwrap';
import { at } from '@test/support/workout-engine';

const PUSHUPS = aTimelineExercise('pushups', 'Pushups', ['reps']);
const ROW = aTimelineExercise('row', 'Row', ['weight', 'reps']);
const reps = (count: number) => ({ reps: count, weight: null, distance: null, rpe: null });

describe('a quick workout (S4-15, Q2)', () => {
  it('starts empty with the elapsed time running and journals its start', () => {
    const fixture = aQuickWorkoutFixture();
    const session = fixture.start();

    expect(session.snapshot()).toEqual({
      phase: 'running',
      startedAt: at(0),
      elapsed: seconds(0),
      exercises: [],
      record: null,
      save: null,
    });
    expect(fixture.journal.load()).toEqual({
      ok: true,
      value: { header: { kind: 'quick', sessionId: 'session-1', startedAt: at(0) }, entries: [] },
    });
    fixture.tickAfter(30);
    expect(session.snapshot().elapsed).toEqual(seconds(30));
  });

  it('adds exercises once each, journaled, with their fields', () => {
    const fixture = aQuickWorkoutFixture();
    const session = fixture.start();

    session.addExercise(ROW);
    session.addExercise(PUSHUPS);
    const snapshot = unwrap(session.addExercise(ROW));

    expect(snapshot.exercises.map(({ exercise, fields }) => [exercise.name, fields])).toEqual([
      ['Row', ['weight', 'reps', 'rpe']],
      ['Pushups', ['reps', 'rpe']],
    ]);
    expect(fixture.journal.entries.filter(({ type }) => type === 'exerciseAdded')).toHaveLength(2);
  });

  it('logs sets one after another, numbered per exercise, and prefills from the previous set', () => {
    const fixture = aQuickWorkoutFixture();
    const session = fixture.start();
    session.addExercise(PUSHUPS);
    session.addExercise(ROW);

    session.logSet(PUSHUPS.id, reps(15));
    fixture.elapse(60);
    session.logSet(ROW.id, reps(10));
    const snapshot = unwrap(session.logSet(PUSHUPS.id, reps(12)));

    const [pushups] = snapshot.exercises;
    expect(pushups?.sets.map(({ origin }) => origin)).toEqual([
      { kind: 'adHoc', stepIndex: 0, setNumber: 1 },
      { kind: 'adHoc', stepIndex: 2, setNumber: 2 },
    ]);
    expect(pushups?.nextValues).toMatchObject({ reps: 12 });
    expect(fixture.journal.entries.filter(({ type }) => type === 'setLog')).toHaveLength(3);
  });

  it('prefills the first set from the last session of the exercise once it is loaded (Q7)', async () => {
    const last = anAdHocSetLog({ exercise: PUSHUPS, values: { reps: 20 } });
    const lookup = new StubLastSessionLookup().answering({ sameRoutine: [], sameExercise: [last] });
    const fixture = aQuickWorkoutFixture({ lastSession: lookup });
    const session = fixture.start();

    session.addExercise(PUSHUPS);
    await flushPromises();

    expect(session.snapshot().exercises[0]?.nextValues).toMatchObject({ reps: 20 });
    expect(lookup.queries).toEqual([{ routineId: null, exerciseIds: [PUSHUPS.id] }]);
  });

  it('starts an exercise without last-session prefill when the lookup fails, logged', async () => {
    const lookup = new StubLastSessionLookup().failingWith(domainError('history.storage', 'x'));
    const fixture = aQuickWorkoutFixture({ lastSession: lookup });
    const session = fixture.start();

    session.addExercise(PUSHUPS);
    await flushPromises();

    expect(session.snapshot().exercises[0]?.nextValues.reps).toBeNull();
    expect(fixture.logger.entriesAt('warn')).toHaveLength(1);
  });

  it('refuses a set of an exercise that was not added, and invalid values', () => {
    const session = aQuickWorkoutFixture().start();
    session.addExercise(PUSHUPS);

    expect(unwrapErr(session.logSet(ROW.id, reps(1))).code).toBe('workout.unknownQuickExercise');
    expect(unwrapErr(session.logSet(PUSHUPS.id, reps(1.5))).code).toBe('workout.invalidSetLog');
  });

  it('corrects a logged set, journaled, and refuses an unknown one', () => {
    const fixture = aQuickWorkoutFixture();
    const session = fixture.start();
    session.addExercise(PUSHUPS);
    session.logSet(PUSHUPS.id, reps(15));

    const snapshot = unwrap(session.editSet(0, reps(14)));

    expect(
      snapshot.exercises[0]?.sets[0]?.status === 'completed' &&
        snapshot.exercises[0].sets[0].values.reps,
    ).toBe(14);
    expect(fixture.journal.entries.at(-1)).toMatchObject({
      type: 'setLog',
      log: { values: { reps: 14 } },
    });
    expect(unwrapErr(session.editSet(9, reps(1))).code).toBe('workout.unknownSetLog');
    expect(unwrapErr(session.editSet(0, reps(-1))).code).toBe('workout.invalidSetLog');
  });

  describe('finishing', () => {
    it('saves the record with every set, then clears the journal', async () => {
      const fixture = aQuickWorkoutFixture();
      const session = fixture.start();
      session.addExercise(PUSHUPS);
      session.logSet(PUSHUPS.id, reps(15));
      fixture.elapse(300);

      const snapshot = unwrap(session.finish('ended'));
      await flushPromises();

      expect(snapshot).toMatchObject({ phase: 'finished', elapsed: seconds(300) });
      expect(fixture.recorder.saved[0]).toMatchObject({
        id: 'session-1',
        routine: null,
        endReason: 'ended',
        endedAt: at(300),
        durations: { total: seconds(300), work: null },
      });
      expect(fixture.recorder.saved[0]?.setLogs).toHaveLength(1);
      expect(session.snapshot().save).toEqual({ status: 'saved', sessionId: 'session-1' });
      expect(fixture.journal.hasJournal).toBe(false);
      expect(fixture.ticker.isRunning).toBe(false);
    });

    it('refuses changes after finishing, but still corrects sets on the summary', async () => {
      const fixture = aQuickWorkoutFixture();
      const session = fixture.start();
      session.addExercise(PUSHUPS);
      session.logSet(PUSHUPS.id, reps(15));
      session.finish('completed');
      await flushPromises();

      expect(unwrapErr(session.addExercise(ROW)).code).toBe('workout.quickWorkoutFinished');
      expect(unwrapErr(session.logSet(PUSHUPS.id, reps(1))).code).toBe(
        'workout.quickWorkoutFinished',
      );
      expect(unwrapErr(session.finish('completed')).code).toBe('workout.quickWorkoutFinished');
      expect(unwrap(session.editSet(0, reps(16))).record?.setLogs[0]).toMatchObject({
        values: { reps: 16 },
      });
    });

    it('keeps the journal and retries after a failed save', async () => {
      const recorder = new RecordingSessionRecorder().failNext(domainError('history.storage', 'x'));
      const fixture = aQuickWorkoutFixture({ recorder });
      const session = fixture.start();
      session.finish('completed');
      await flushPromises();

      expect(session.snapshot().save?.status).toBe('failed');
      expect(fixture.journal.hasJournal).toBe(true);
      session.retrySave();
      await flushPromises();
      expect(session.snapshot().save?.status).toBe('saved');
    });
  });

  it('stops the ticker and frees the slot on dispose, once', () => {
    const fixture = aQuickWorkoutFixture();
    const session = fixture.start();

    session.dispose();
    session.dispose();

    expect(fixture.ticker.isRunning).toBe(false);
    expect(fixture.disposals).toBe(1);
  });

  it('notifies listeners on change and keeps the snapshot otherwise; unsubscribing stops it', () => {
    const fixture = aQuickWorkoutFixture();
    const session = fixture.start();
    const listener = jest.fn();
    const unsubscribe = session.subscribe(listener);

    fixture.tickAfter(0);
    session.addExercise(PUSHUPS);
    unsubscribe();
    session.addExercise(ROW);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('shows a notice-free failure: a journal write failure is logged and the workout continues', () => {
    const fixture = aQuickWorkoutFixture();
    fixture.journal.failWith('disk');
    const session = fixture.start();

    expect(unwrap(session.addExercise(PUSHUPS)).exercises).toHaveLength(1);
    expect(fixture.logger.entriesAt('warn').length).toBeGreaterThan(0);
  });
});

describe('a quick workout restored from its journal (S4-09, S4-15)', () => {
  it('rebuilds exercises and sets, the latest value per set winning', () => {
    const original = aQuickWorkoutFixture();
    const first = original.start();
    first.addExercise(PUSHUPS);
    first.logSet(PUSHUPS.id, reps(15));
    first.logSet(PUSHUPS.id, reps(11));
    first.editSet(0, reps(13));

    const fixture = aQuickWorkoutFixture({ journal: original.journal });
    fixture.elapse(90);
    const session = fixture.resume();

    expect(session.snapshot()).toMatchObject({ phase: 'running', elapsed: seconds(90) });
    expect(session.snapshot().exercises[0]?.sets).toEqual([
      expect.objectContaining({ values: expect.objectContaining({ reps: 13 }) }),
      expect.objectContaining({ values: expect.objectContaining({ reps: 11 }) }),
    ]);
    expect(unwrap(session.logSet(PUSHUPS.id, reps(9))).exercises[0]?.sets[2]?.origin).toEqual({
      kind: 'adHoc',
      stepIndex: 2,
      setNumber: 3,
    });
  });

  it('restores a finished quick workout as finished and saves it under the journal id (R1)', async () => {
    const original = aQuickWorkoutFixture({
      recorder: new RecordingSessionRecorder().failNext(domainError('history.storage', 'x')),
    });
    original.start().finish('completed');
    await flushPromises();

    const fixture = aQuickWorkoutFixture({
      journal: original.journal,
      idGenerator: new SequentialIdGenerator('other'),
    });
    const session = fixture.resume();
    await flushPromises();

    expect(session.snapshot().phase).toBe('finished');
    expect(fixture.recorder.saved.map(({ id }) => id)).toEqual(['session-1']);
  });
});
