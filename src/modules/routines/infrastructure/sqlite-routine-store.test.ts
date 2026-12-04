import { sql } from 'drizzle-orm';

import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { routineIdOf } from '@test/builders/routine-ids';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { describeRoutineRepositoryContract } from '@test/contracts/routines/routine-repository.contract';
import {
  createSqliteRoutineStore,
  runRawSql,
  type SqliteStoreFixture,
} from '@test/support/sqlite-module-stores';
import { unwrap } from '@test/support/unwrap';

import type { SqliteRoutineStore } from './sqlite-routine-store';

const T1 = unwrap(instantFromEpochMilliseconds(1_767_225_600_000));

describeRoutineRepositoryContract('SqliteRoutineStore', {
  create: async () => (await createSqliteRoutineStore()).store,
});

describe('SqliteRoutineStore (S2-10)', () => {
  let fixture: SqliteStoreFixture<SqliteRoutineStore>;

  beforeEach(async () => {
    fixture = await createSqliteRoutineStore();
  });

  afterEach(() => {
    fixture.close();
  });

  const storageFailure = (cause: RegExp) => ({
    ok: false,
    error: expect.objectContaining({
      code: 'routines.storageFailed',
      details: { cause: expect.stringMatching(cause) },
    }),
  });

  it('stores one row per routine: name, notes, document v1 and the instant', async () => {
    await fixture.store.save(aDemoRoutine(), T1);

    const rows = fixture.database.all<Record<string, unknown>>(
      sql`SELECT id, name, notes, document_version, updated_at FROM routines`,
    );

    expect(rows).toEqual([
      { id: 'demo', name: 'Demo circuit', notes: '', document_version: 1, updated_at: T1 },
    ]);
  });

  it('fails every method with routines.storageFailed when the database fails, never throwing', async () => {
    fixture.close();
    const failure = storageFailure(/\S/);

    expect(await fixture.store.save(aDemoRoutine(), T1)).toEqual(failure);
    expect(await fixture.store.findById(routineIdOf('demo'))).toEqual(failure);
    expect(await fixture.store.list()).toEqual(failure);
    expect(await fixture.store.delete(routineIdOf('demo'))).toEqual(failure);
  });

  it('refuses to store a routine with a non-finite value and stores nothing', async () => {
    const routine = aRoutine().with(aBlock().repeat(Number.POSITIVE_INFINITY)).build();

    expect(await fixture.store.save(routine, T1)).toEqual(storageFailure(/repeat/));
    expect(await fixture.store.list()).toEqual({ ok: true, value: [] });
  });

  it.each([
    ['a corrupt document', `UPDATE routines SET document = '{"root": 1}'`, /root/],
    ['an unknown document version', `UPDATE routines SET document_version = 9`, /version 9/],
    ['a blank id', `UPDATE routines SET id = ' '`, /id/],
  ])('reports %s as routines.storageFailed when reading', async (_case, statement, cause) => {
    await fixture.store.save(aDemoRoutine(), T1);
    runRawSql(fixture.database, statement);

    expect(await fixture.store.list()).toEqual(storageFailure(cause));
  });

  it('reports a corrupt row found by id as routines.storageFailed', async () => {
    await fixture.store.save(aDemoRoutine(), T1);
    runRawSql(fixture.database, `UPDATE routines SET document = 'not json'`);

    expect(await fixture.store.findById(routineIdOf('demo'))).toEqual(storageFailure(/JSON/));
  });
});
