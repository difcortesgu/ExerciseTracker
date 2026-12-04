import { describeRoutineRepositoryContract } from '@test/contracts/routines/routine-repository.contract';
import { aRoutine } from '@test/builders/routine.builder';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { unwrap } from '@test/support/unwrap';

import { InMemoryRoutineStore } from './in-memory-routine-store';

const T1 = unwrap(instantFromEpochMilliseconds(1_000));

describeRoutineRepositoryContract('InMemoryRoutineStore', () => new InMemoryRoutineStore());

describe('InMemoryRoutineStore test helpers', () => {
  it('starts with arranged stored routines', async () => {
    const routine = aRoutine().build();

    const store = new InMemoryRoutineStore([{ routine, updatedAt: T1 }]);

    expect(await store.findById(routine.id)).toEqual({
      ok: true,
      value: { routine, updatedAt: T1 },
    });
  });

  it('fails every method with routines.storageFailed (never throws) until it recovers', async () => {
    const routine = aRoutine().build();
    const store = new InMemoryRoutineStore();
    const failure = {
      ok: false,
      error: expect.objectContaining({
        code: 'routines.storageFailed',
        details: { cause: 'disk I/O error' },
      }),
    };

    store.failWith(new Error('disk I/O error'));

    expect(await store.save(routine, T1)).toEqual(failure);
    expect(await store.findById(routine.id)).toEqual(failure);
    expect(await store.list()).toEqual(failure);
    expect(await store.delete(routine.id)).toEqual(failure);
    store.recover();
    expect(await store.list()).toEqual({ ok: true, value: [] });
  });

  it('fails only writes when asked to, until it recovers', async () => {
    const routine = aRoutine().build();
    const store = new InMemoryRoutineStore([{ routine, updatedAt: T1 }]);

    store.failWritesWith('disk full');

    expect(await store.findById(routine.id)).toMatchObject({ ok: true });
    expect(await store.save(routine, T1)).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed' },
    });
    expect(await store.delete(routine.id)).toMatchObject({ ok: false });
    store.recover();
    expect(await store.delete(routine.id)).toEqual({ ok: true, value: true });
  });

  it('counts successful writes', async () => {
    const store = new InMemoryRoutineStore();
    const routine = aRoutine().build();

    await store.save(routine, T1);
    await store.delete(routine.id);
    store.failWith('boom');
    await store.save(routine, T1);

    expect(store.writeCount).toBe(2);
  });
});
