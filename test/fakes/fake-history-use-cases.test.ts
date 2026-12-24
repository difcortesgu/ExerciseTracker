import { aSessionDetail } from '@test/builders/session-detail.builder';
import { aSessionSummary } from '@test/builders/session-record.builder';
import { unwrap } from '@test/support/unwrap';

import { FakeHistoryUseCases, type FakeSession } from './fake-history-use-cases';

const session = (id: string): FakeSession => {
  const detail = aSessionDetail(id);
  return { summary: aSessionSummary({ id: detail.session.id }), detail };
};

const reps = (value: number) => ({ reps: value, weight: null, distance: null, rpe: null });

describe('FakeHistoryUseCases', () => {
  it('pages the sessions with a cursor and ends with a null cursor', async () => {
    const fake = new FakeHistoryUseCases([session('a'), session('b'), session('c')], 2);

    const first = unwrap(await fake.listSessions(null));
    const second = unwrap(await fake.listSessions(first.next));

    expect(first.items).toHaveLength(2);
    expect(first.next).not.toBeNull();
    expect(second.items).toHaveLength(1);
    expect(second.next).toBeNull();
  });

  it('answers a storage error while failing and works again after recovering', async () => {
    const fake = new FakeHistoryUseCases([session('a')]);
    fake.failStorage();
    expect((await fake.listSessions(null)).ok).toBe(false);

    fake.recover();

    expect((await fake.listSessions(null)).ok).toBe(true);
  });

  it('answers history.notFound for an unknown session', async () => {
    const result = await new FakeHistoryUseCases([]).getSession(aSessionDetail('x').session.id);

    expect(result.ok ? null : result.error.code).toBe('history.notFound');
  });

  it('applies an edit, a log delete and a session delete', async () => {
    const one = session('a');
    const fake = new FakeHistoryUseCases([one]);
    const id = one.summary.id;

    await fake.updateSetLog({ sessionId: id, stepIndex: 3, values: reps(9) });
    expect(unwrap(await fake.getSession(id)).groups[0]?.logs[0]).toMatchObject({
      values: { reps: 9 },
    });

    await fake.deleteSetLog(id, 3);
    expect(unwrap(await fake.getSession(id)).groups).toHaveLength(0);

    await fake.deleteSession(id);
    expect(unwrap(await fake.listSessions(null)).items).toHaveLength(0);
  });

  it('reports an invalid edit and leaves the log unchanged', async () => {
    const one = session('a');
    const fake = new FakeHistoryUseCases([one]);

    const result = await fake.updateSetLog({
      sessionId: one.summary.id,
      stepIndex: 3,
      values: reps(1.5),
    });

    expect(result.ok ? null : result.error.code).toBe('workout.invalidSetLog');
    expect(unwrap(await fake.getSession(one.summary.id)).groups[0]?.logs[0]).toMatchObject({
      values: { reps: 12 },
    });
  });

  it('answers history.notFound for an edit of an unknown log', async () => {
    const one = session('a');
    const result = await new FakeHistoryUseCases([one]).updateSetLog({
      sessionId: one.summary.id,
      stepIndex: 99,
      values: reps(1),
    });

    expect(result.ok ? null : result.error.code).toBe('history.notFound');
  });

  it('fails every write while the storage fails', async () => {
    const one = session('a');
    const fake = new FakeHistoryUseCases([one]);
    fake.failStorage();

    const results = await Promise.all([
      fake.getSession(one.summary.id),
      fake.updateSetLog({ sessionId: one.summary.id, stepIndex: 3, values: reps(1) }),
      fake.deleteSetLog(one.summary.id, 3),
      fake.deleteSession(one.summary.id),
    ]);

    expect(results.map((result) => result.ok)).toEqual([false, false, false, false]);
  });
});
