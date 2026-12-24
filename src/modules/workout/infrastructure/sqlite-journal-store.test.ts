import { getTableConfig } from 'drizzle-orm/sqlite-core';

import {
  aTimedJournalHeader,
  describeJournalStoreContract,
} from '@test/contracts/workout/journal-store.contract';
import {
  createSqliteJournalStore,
  runRawSql,
  type SqliteStoreFixture,
} from '@test/support/sqlite-module-stores';
import { unwrap } from '@test/support/unwrap';
import { at } from '@test/support/workout-engine';

import { workoutJournal, workoutJournalEntries } from './journal.schema';
import type { SqliteJournalStore } from './sqlite-journal-store';

describeJournalStoreContract('SqliteJournalStore', {
  create: async () => (await createSqliteJournalStore()).store,
});

describe('journal schema (S4-09, ADR-007 §3)', () => {
  it('keeps one journal row and its entries in append order', () => {
    expect(getTableConfig(workoutJournal).columns.map(({ name }) => name)).toEqual([
      'id',
      'version',
      'header',
    ]);
    expect(getTableConfig(workoutJournalEntries).columns.map(({ name }) => name)).toEqual([
      'seq',
      'type',
      'payload',
    ]);
  });
});

describe('SqliteJournalStore (S4-09)', () => {
  let fixture: SqliteStoreFixture<SqliteJournalStore>;
  const entry = { type: 'quickFinished', reason: 'completed', at: at(1) } as const;

  beforeEach(async () => {
    fixture = await createSqliteJournalStore();
  });

  afterEach(() => {
    fixture.close();
  });

  it('fails every method with workout.journalStorage when the database fails, never throwing', () => {
    fixture.close();
    const failure = {
      ok: false,
      error: expect.objectContaining({ code: 'workout.journalStorage' }),
    };

    expect(fixture.store.begin(aTimedJournalHeader())).toEqual(failure);
    expect(fixture.store.append(entry)).toEqual(failure);
    expect(fixture.store.load()).toEqual(failure);
    expect(fixture.store.clear()).toEqual(failure);
  });

  it.each([
    ['an unknown format version', 'UPDATE workout_journal SET version = 9', /version 9/],
    ['a corrupt header', `UPDATE workout_journal SET header = '{'`, /JSON/],
    ['a corrupt entry', `UPDATE workout_journal_entries SET payload = '{"type":"x"}'`, /type/],
  ])('reports %s as workout.journalCorrupt', (_case, statement, reason) => {
    unwrap(fixture.store.begin(aTimedJournalHeader()));
    unwrap(fixture.store.append(entry));
    runRawSql(fixture.database, statement);

    expect(fixture.store.load()).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: 'workout.journalCorrupt',
        details: { reason: expect.stringMatching(reason) },
      }),
    });
  });
});
