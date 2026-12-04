import { domainError } from '@shared/domain/domain-error';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { FakeClock } from '@test/fakes/fake-clock';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { createSaveRoutine } from './save-routine';

const REFERENCES = [
  anExerciseReference().withId(DEMO_EXERCISES.pushups).build(),
  anExerciseReference().withId(DEMO_EXERCISES.squats).build(),
];

function setUp(lookup = new FakeExerciseReferences(REFERENCES)) {
  const store = new InMemoryRoutineStore();
  const clock = new FakeClock();
  const logger = new RecordingLogger();
  const saveRoutine = createSaveRoutine({
    writer: store,
    getExerciseReferences: lookup.getExerciseReferences,
    clock,
    logger,
  });
  return { store, clock, logger, saveRoutine };
}

describe('createSaveRoutine (S2-11, decision Q6)', () => {
  it('stores a ready routine with the clock time and says it is Ready', async () => {
    const { saveRoutine, store, clock } = setUp();
    const routine = aDemoRoutine();

    const saved = unwrap(await saveRoutine(routine));

    expect(saved).toMatchObject({ routine, check: { status: 'ready' } });
    expect(await store.findById(routine.id)).toEqual({
      ok: true,
      value: { routine, updatedAt: clock.now() },
    });
  });

  it('stores a draft as well and returns its issues', async () => {
    const { saveRoutine, store } = setUp();
    const draft = aRoutine().with(aBlock().withNoChildren()).build();

    const saved = unwrap(await saveRoutine(draft));

    expect(saved.check).toMatchObject({
      status: 'draft',
      issues: [{ code: 'routines.emptyBlock' }],
    });
    expect(store.writeCount).toBe(1);
  });

  it('stores the name trimmed with inner whitespace collapsed and returns the stored routine', async () => {
    const { saveRoutine, store } = setUp();
    const routine = { ...aDemoRoutine(), name: '  Demo   circuit ' };

    const saved = unwrap(await saveRoutine(routine));

    expect(saved.routine.name).toBe('Demo circuit');
    expect(unwrap(await store.findById(routine.id))?.routine.name).toBe('Demo circuit');
  });

  it('refuses a name over 80 or notes over 2 000 characters and stores nothing', async () => {
    const { saveRoutine, store, logger } = setUp();
    const routine = { ...aDemoRoutine(), name: 'a'.repeat(81), notes: 'n'.repeat(2_001) };

    const error = unwrapErr(await saveRoutine(routine));

    expect(error).toMatchObject({ code: 'routines.invalidDetails' });
    expect('issues' in error && error.issues.map(({ code }) => code)).toEqual([
      'routines.nameTooLong',
      'routines.notesTooLong',
    ]);
    expect(store.writeCount).toBe(0);
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('stores nothing when the exercises cannot be resolved', async () => {
    const error = domainError('exercises.storageFailed', 'The exercise library could not be read.');
    const { saveRoutine, store } = setUp(new FakeExerciseReferences().failWith(error));

    expect(await saveRoutine(aDemoRoutine())).toEqual({ ok: false, error });
    expect(store.writeCount).toBe(0);
  });

  it('returns and logs a storage failure', async () => {
    const { saveRoutine, store, logger } = setUp();
    store.failWith('disk full');

    expect(await saveRoutine(aDemoRoutine())).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
