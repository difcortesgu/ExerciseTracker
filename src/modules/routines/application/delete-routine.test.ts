import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { routineIdOf } from '@test/builders/routine-ids';
import { aRoutine } from '@test/builders/routine.builder';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap } from '@test/support/unwrap';

import { createDeleteRoutine } from './delete-routine';

const routine = aRoutine().withId('r-1').build();

function setUp() {
  const store = new InMemoryRoutineStore([
    { routine, updatedAt: unwrap(instantFromEpochMilliseconds(1)) },
  ]);
  const logger = new RecordingLogger();
  return { store, logger, deleteRoutine: createDeleteRoutine({ writer: store, logger }) };
}

describe('createDeleteRoutine (S2-11, A10)', () => {
  it('removes the routine', async () => {
    const { deleteRoutine, store } = setUp();

    expect(await deleteRoutine(routine.id)).toEqual({ ok: true, value: undefined });
    expect(await store.findById(routine.id)).toEqual({ ok: true, value: null });
  });

  it('answers routines.notFound for an unknown id', async () => {
    const { deleteRoutine, logger } = setUp();

    expect(await deleteRoutine(routineIdOf('missing'))).toMatchObject({
      ok: false,
      error: { code: 'routines.notFound' },
    });
    expect(logger.entriesAt('info')).toHaveLength(1);
  });

  it('returns and logs a storage failure', async () => {
    const { deleteRoutine, store, logger } = setUp();
    store.failWith('disk full');

    expect(await deleteRoutine(routine.id)).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
