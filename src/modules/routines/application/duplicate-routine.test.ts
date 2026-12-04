import { durationConstant } from '@shared/domain/duration';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { routineIdOf } from '@test/builders/routine-ids';
import { aRoutine } from '@test/builders/routine.builder';
import { FakeClock } from '@test/fakes/fake-clock';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap } from '@test/support/unwrap';

import { createDuplicateRoutine } from './duplicate-routine';

const EARLIER = unwrap(instantFromEpochMilliseconds(1));

function setUp(
  store = new InMemoryRoutineStore([{ routine: aDemoRoutine(), updatedAt: EARLIER }]),
) {
  const clock = new FakeClock();
  clock.advanceBy(durationConstant(5));
  const logger = new RecordingLogger();
  const duplicateRoutine = createDuplicateRoutine({
    reader: store,
    writer: store,
    newId: sequentialNodeIds('copy'),
    clock,
    logger,
  });
  return { store, clock, logger, duplicateRoutine };
}

describe('createDuplicateRoutine (S2-09, S2-11)', () => {
  it('stores the copy immediately, named "(copy)", saved now, and returns its id', async () => {
    const { duplicateRoutine, store, clock } = setUp();

    const copyId = unwrap(await duplicateRoutine(aDemoRoutine().id));

    const stored = unwrap(await store.findById(copyId));
    expect(copyId).toBe('copy-1');
    expect(stored?.routine.name).toBe('Demo circuit (copy)');
    expect(stored?.updatedAt).toBe(clock.now());
    expect(unwrap(await store.list())).toHaveLength(2);
  });

  it('picks the first free copy name among every stored routine', async () => {
    const store = new InMemoryRoutineStore([
      { routine: aDemoRoutine(), updatedAt: EARLIER },
      { routine: aRoutine().named('Demo circuit (copy)').build(), updatedAt: EARLIER },
    ]);
    const { duplicateRoutine } = setUp(store);

    const copyId = unwrap(await duplicateRoutine(aDemoRoutine().id));

    expect(unwrap(await store.findById(copyId))?.routine.name).toBe('Demo circuit (copy 2)');
  });

  it('answers routines.notFound for an unknown id and stores nothing', async () => {
    const { duplicateRoutine, store } = setUp();

    expect(await duplicateRoutine(routineIdOf('missing'))).toMatchObject({
      ok: false,
      error: { code: 'routines.notFound' },
    });
    expect(store.writeCount).toBe(0);
  });

  it('returns and logs a storage failure', async () => {
    const { duplicateRoutine, store, logger } = setUp();
    store.failWith('disk');

    expect(await duplicateRoutine(aDemoRoutine().id)).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('returns a failure to save the copy', async () => {
    const { duplicateRoutine, store } = setUp();
    store.failWritesWith('disk full');

    expect(await duplicateRoutine(aDemoRoutine().id)).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed', details: { cause: 'disk full' } },
    });
  });
});
