import { sql } from 'drizzle-orm';

import { aSessionRecord } from '@test/builders/session-record.builder';
import { describeSessionRepositoryContract } from '@test/contracts/history/session-repository.contract';
import {
  createSqliteSessionRepository,
  runRawSql,
  type SqliteStoreFixture,
} from '@test/support/sqlite-module-stores';
import { unwrap } from '@test/support/unwrap';

import type { SqliteSessionRepository } from './sqlite-session-repository';

describeSessionRepositoryContract('SqliteSessionRepository', {
  create: async () => (await createSqliteSessionRepository()).store,
});

describe('SqliteSessionRepository (S4-07)', () => {
  let fixture: SqliteStoreFixture<SqliteSessionRepository>;
  const record = aSessionRecord();

  beforeEach(async () => {
    fixture = await createSqliteSessionRepository();
  });

  afterEach(() => {
    fixture.close();
  });

  const storageFailure = (cause: RegExp) => ({
    ok: false,
    error: expect.objectContaining({
      code: 'history.storage',
      details: { cause: expect.stringMatching(cause) },
    }),
  });

  it('stores canonical units in columns (ms, kg, m, epoch ms)', async () => {
    unwrap(await fixture.store.save(record));

    expect(
      fixture.database.all(
        sql`SELECT id, routine_id, routine_name, end_reason, total_ms, active_ms FROM sessions`,
      ),
    ).toEqual([
      {
        id: 'session-1',
        routine_id: 'routine-demo',
        routine_name: 'Demo',
        end_reason: 'completed',
        total_ms: 600_000,
        active_ms: 570_000,
      },
    ]);
    expect(
      fixture.database.all(
        sql`SELECT step_index, status, origin_kind, reps, duration_ms FROM session_set_logs`,
      ),
    ).toEqual([
      { step_index: 3, status: 'completed', origin_kind: 'planned', reps: 12, duration_ms: 35_000 },
      { step_index: 5, status: 'skipped', origin_kind: 'planned', reps: null, duration_ms: null },
    ]);
  });

  it('fails every method with history.storage when the database fails, never throwing', async () => {
    fixture.close();
    const failure = storageFailure(/\S/);
    const [log] = record.setLogs;
    if (log?.status !== 'completed') throw new Error('The default record starts with a set.');

    expect(await fixture.store.save(record)).toEqual(failure);
    expect(await fixture.store.get(record.id)).toEqual(failure);
    expect(await fixture.store.list({ after: null, limit: 5 })).toEqual(failure);
    expect(await fixture.store.replaceSetLog(record.id, log)).toEqual(failure);
    expect(await fixture.store.deleteSetLog(record.id, 3)).toEqual(failure);
    expect(await fixture.store.delete(record.id)).toEqual(failure);
    expect(await fixture.store.latestOfRoutine(record.routine?.id ?? never())).toEqual(failure);
    expect(await fixture.store.latestLogsOf([log.exerciseId])).toEqual(failure);
  });

  it.each([
    ['an unknown end reason', `UPDATE sessions SET end_reason = 'paused'`, /end reason/],
    ['a negative duration', `UPDATE sessions SET total_ms = -1`, /total/],
    ['a routine id without its name', `UPDATE sessions SET routine_name = NULL`, /routine/],
    ['a blank id', `UPDATE sessions SET id = ' '`, /id/],
  ])('reports %s as history.storage when reading', async (_case, statement, cause) => {
    unwrap(await fixture.store.save(record));
    runRawSql(fixture.database, statement);

    expect(await fixture.store.list({ after: null, limit: 5 })).toEqual(storageFailure(cause));
  });

  it.each([
    ['an unknown status', `UPDATE session_set_logs SET status = 'maybe'`, /status/],
    ['an unknown origin kind', `UPDATE session_set_logs SET origin_kind = 'other'`, /origin/],
    ['corrupt rounds', `UPDATE session_set_logs SET rounds = 'not json'`, /rounds/],
    ['missing rounds', `UPDATE session_set_logs SET rounds = NULL`, /rounds is missing/],
    [
      'rounds of the wrong shape',
      `UPDATE session_set_logs SET rounds = '[{"number": 1}]'`,
      /round/,
    ],
    ['a corrupt block path', `UPDATE session_set_logs SET block_path = '["a"]'`, /block path/],
    ['a negative weight', `UPDATE session_set_logs SET weight_kg = -5`, /weight/],
    [
      'a completed set without duration',
      `UPDATE session_set_logs SET duration_ms = NULL`,
      /duration/,
    ],
  ])('reports %s of a set log as history.storage when reading', async (_case, statement, cause) => {
    unwrap(await fixture.store.save(record));
    runRawSql(fixture.database, statement);

    expect(await fixture.store.get(record.id)).toEqual(storageFailure(cause));
  });

  it('saves nothing of a session when one of its logs cannot be written (one transaction)', async () => {
    runRawSql(
      fixture.database,
      `CREATE TRIGGER fail_logs BEFORE INSERT ON session_set_logs BEGIN SELECT RAISE(ABORT, 'disk full'); END`,
    );

    expect(await fixture.store.save(record)).toEqual(storageFailure(/disk full/));
    runRawSql(fixture.database, 'DROP TRIGGER fail_logs');
    expect(await fixture.store.get(record.id)).toEqual({ ok: true, value: null });
  });
});

function never(): never {
  throw new Error('The default record has a routine.');
}
