import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { routineIdOf } from '@test/builders/routine-ids';
import { aRoutine } from '@test/builders/routine.builder';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap } from '@test/support/unwrap';

import { createGetRoutine } from './get-routine';

const routine = aRoutine().withId('r-1').build();

function setUp() {
  const store = new InMemoryRoutineStore([
    { routine, updatedAt: unwrap(instantFromEpochMilliseconds(1)) },
  ]);
  const logger = new RecordingLogger();
  return { store, logger, getRoutine: createGetRoutine({ reader: store, logger }) };
}

describe('createGetRoutine (S2-11)', () => {
  it('returns the stored routine', async () => {
    expect(await setUp().getRoutine(routine.id)).toEqual({ ok: true, value: routine });
  });

  it('answers routines.notFound for an unknown id and logs it at info', async () => {
    const { getRoutine, logger } = setUp();

    expect(await getRoutine(routineIdOf('missing'))).toEqual({
      ok: false,
      error: expect.objectContaining({ code: 'routines.notFound', details: { id: 'missing' } }),
    });
    expect(logger.entriesAt('info')).toHaveLength(1);
  });

  it('returns and logs a storage failure', async () => {
    const { getRoutine, store, logger } = setUp();
    store.failWith(new Error('disk I/O error'));

    expect(await getRoutine(routine.id)).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
