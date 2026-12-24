import { aSessionRecord } from '@test/builders/session-record.builder';
import { describeSessionRepositoryContract } from '@test/contracts/history/session-repository.contract';

import { InMemorySessionRepository } from './in-memory-session-repository';

describeSessionRepositoryContract(
  'InMemorySessionRepository',
  () => new InMemorySessionRepository(),
);

describe('InMemorySessionRepository test helpers', () => {
  it('starts with arranged sessions', async () => {
    const record = aSessionRecord();

    const repository = new InMemorySessionRepository([record]);

    expect(await repository.get(record.id)).toEqual({ ok: true, value: record });
  });

  it('fails every method with history.storage (never throws) until it recovers', async () => {
    const record = aSessionRecord();
    const repository = new InMemorySessionRepository([record]);
    const failure = {
      ok: false,
      error: expect.objectContaining({ code: 'history.storage', details: { cause: 'disk full' } }),
    };

    repository.failWith('disk full');

    expect(await repository.save(record)).toEqual(failure);
    expect(await repository.get(record.id)).toEqual(failure);
    expect(await repository.list({ after: null, limit: 5 })).toEqual(failure);
    expect(await repository.replaceSetLog(record.id, aCompletedLog(record))).toEqual(failure);
    expect(await repository.deleteSetLog(record.id, 3)).toEqual(failure);
    expect(await repository.delete(record.id)).toEqual(failure);
    expect(await repository.latestOfRoutine(record.routine?.id ?? fail())).toEqual(failure);
    expect(await repository.latestLogsOf([])).toEqual(failure);

    repository.recover();
    expect(await repository.get(record.id)).toEqual({ ok: true, value: record });
  });

  it('fails only writes with history.storage while reads keep working', async () => {
    const record = aSessionRecord();
    const repository = new InMemorySessionRepository([record]);

    repository.failWritesWith('read-only');

    expect(await repository.save(record)).toMatchObject({ error: { code: 'history.storage' } });
    expect(await repository.deleteSetLog(record.id, 3)).toMatchObject({ ok: false });
    expect(await repository.delete(record.id)).toMatchObject({ ok: false });
    expect(await repository.get(record.id)).toEqual({ ok: true, value: record });
    repository.recover();
    expect(await repository.delete(record.id)).toEqual({ ok: true, value: undefined });
  });

  it('counts saves', async () => {
    const repository = new InMemorySessionRepository();

    await repository.save(aSessionRecord());

    expect(repository.saveCount).toBe(1);
  });
});

function aCompletedLog(record: ReturnType<typeof aSessionRecord>) {
  const log = record.setLogs.find((each) => each.status === 'completed');
  if (log?.status !== 'completed') throw new Error('The default record has a completed log.');
  return log;
}

function fail(): never {
  throw new Error('The default record has a routine.');
}
