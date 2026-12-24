import { aSessionRecord } from '@test/builders/session-record.builder';
import { sessionIdOf } from '@test/contracts/history/session-repository.contract';
import { aHistoryFixture } from '@test/support/history-fixture';
import { unwrap } from '@test/support/unwrap';

import { createDeleteSession } from './delete-session';
import { createDeleteSetLog } from './delete-set-log';
import { createRecordSession } from './record-session';

const record = aSessionRecord();

describe('DeleteSetLog (S4-14, Q3)', () => {
  it('removes one log, keeps the session and publishes setLogDeleted', async () => {
    const fixture = aHistoryFixture([record]);

    unwrap(await createDeleteSetLog(fixture)(record.id, 3));

    expect(unwrap(await fixture.repository.get(record.id))?.setLogs).toEqual([record.setLogs[1]]);
    expect(fixture.published).toEqual([
      { type: 'SessionChanged', sessionId: record.id, change: 'setLogDeleted' },
    ]);
  });

  it('answers history.notFound without publishing', async () => {
    const fixture = aHistoryFixture([record]);

    const result = await createDeleteSetLog(fixture)(record.id, 9);

    expect(result).toMatchObject({ ok: false, error: { code: 'history.notFound' } });
    expect(fixture.published).toEqual([]);
  });
});

describe('DeleteSession (S4-14)', () => {
  it('removes the session with its logs and publishes deleted', async () => {
    const fixture = aHistoryFixture([record]);

    unwrap(await createDeleteSession(fixture)(record.id));

    expect(unwrap(await fixture.repository.get(record.id))).toBeNull();
    expect(fixture.published).toEqual([
      { type: 'SessionChanged', sessionId: record.id, change: 'deleted' },
    ]);
  });

  it('answers history.notFound without publishing', async () => {
    const fixture = aHistoryFixture();

    const result = await createDeleteSession(fixture)(sessionIdOf('nope'));

    expect(result).toMatchObject({ ok: false, error: { code: 'history.notFound' } });
    expect(fixture.published).toEqual([]);
  });
});

describe('RecordSession (S4-08)', () => {
  it('saves the record and publishes recorded once, also when saved again (retry)', async () => {
    const fixture = aHistoryFixture();
    const recordSession = createRecordSession(fixture);

    unwrap(await recordSession(record));
    unwrap(await recordSession(record));

    expect(unwrap(await fixture.repository.get(record.id))).toEqual(record);
    expect(fixture.published).toEqual([
      { type: 'SessionChanged', sessionId: record.id, change: 'recorded' },
    ]);
  });

  it.each([
    [
      'reading',
      (fixture: ReturnType<typeof aHistoryFixture>) => fixture.repository.failWith('disk'),
    ],
    [
      'writing',
      (fixture: ReturnType<typeof aHistoryFixture>) => fixture.repository.failWritesWith('disk'),
    ],
  ])('passes a storage failure when %s on, logs it and publishes nothing', async (_case, fail) => {
    const fixture = aHistoryFixture();
    fail(fixture);

    const result = await createRecordSession(fixture)(record);

    expect(result).toMatchObject({ ok: false, error: { code: 'history.storage' } });
    expect(fixture.logger.entriesAt('warn')).toHaveLength(1);
    expect(fixture.published).toEqual([]);
  });
});
