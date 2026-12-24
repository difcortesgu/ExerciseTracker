import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aSessionRecord } from '@test/builders/session-record.builder';
import { sessionIdOf } from '@test/contracts/history/session-repository.contract';
import { aHistoryFixture } from '@test/support/history-fixture';
import { unwrap } from '@test/support/unwrap';

import { createListSessions, HISTORY_PAGE_SIZE } from './list-sessions';

const sessionAt = (index: number) =>
  aSessionRecord({
    id: sessionIdOf(`s${String(index).padStart(2, '0')}`),
    startedAt: unwrap(instantFromEpochMilliseconds(aSessionRecord().startedAt + index * 60_000)),
  });

describe('ListSessions (S4-14)', () => {
  it('returns the first page of summaries, newest first, with a cursor to the next', async () => {
    const records = Array.from({ length: HISTORY_PAGE_SIZE + 1 }, (_, index) => sessionAt(index));
    const fixture = aHistoryFixture(records);
    const listSessions = createListSessions(fixture);

    const page = unwrap(await listSessions(null));

    expect(page.items).toHaveLength(HISTORY_PAGE_SIZE);
    expect(page.items[0]).toMatchObject({ id: `s${HISTORY_PAGE_SIZE}`, routineName: 'Demo' });
    expect(page.next).not.toBeNull();
    expect(unwrap(await listSessions(page.next)).items.map(({ id }) => id)).toEqual(['s00']);
  });

  it('passes a storage failure on and logs it', async () => {
    const fixture = aHistoryFixture();
    fixture.repository.failWith('disk');

    const result = await createListSessions(fixture)(null);

    expect(result).toMatchObject({ ok: false, error: { code: 'history.storage' } });
    expect(fixture.logger.entriesAt('warn')).toHaveLength(1);
  });
});
