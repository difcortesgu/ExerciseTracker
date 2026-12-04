import { sql } from 'drizzle-orm';

import { describeUnitPreferencesStoreContract } from '@test/contracts/settings/unit-preferences-store.contract';
import {
  createSqliteUnitPreferencesStore,
  runRawSql,
  type SqliteStoreFixture,
} from '@test/support/sqlite-module-stores';

import type { SqliteUnitPreferencesStore } from './sqlite-unit-preferences-store';

describeUnitPreferencesStoreContract('SqliteUnitPreferencesStore', {
  create: async () => (await createSqliteUnitPreferencesStore()).store,
});

describe('SqliteUnitPreferencesStore (S2-14, ADR-005 §7)', () => {
  let fixture: SqliteStoreFixture<SqliteUnitPreferencesStore>;

  beforeEach(async () => {
    fixture = await createSqliteUnitPreferencesStore();
  });

  afterEach(() => {
    fixture.close();
  });

  const storageFailure = (cause: RegExp) => ({
    ok: false,
    error: expect.objectContaining({
      code: 'settings.storageFailed',
      details: { cause: expect.stringMatching(cause) },
    }),
  });

  const storeRawValue = (value: string) =>
    runRawSql(fixture.database, `INSERT INTO settings (key, value) VALUES ('units', '${value}')`);

  it('stores the preference as JSON under the key "units" in one row', async () => {
    await fixture.store.save({ weight: 'lb', distance: 'imperial' });
    await fixture.store.save({ weight: 'kg', distance: 'imperial' });

    const rows = fixture.database.all<Record<string, unknown>>(
      sql`SELECT key, value FROM settings`,
    );

    expect(rows).toEqual([{ key: 'units', value: '{"weight":"kg","distance":"imperial"}' }]);
  });

  it('leaves other settings untouched', async () => {
    runRawSql(fixture.database, `INSERT INTO settings (key, value) VALUES ('other', '1')`);

    await fixture.store.save({ weight: 'lb', distance: 'metric' });

    expect(await fixture.store.load()).toEqual({
      ok: true,
      value: { weight: 'lb', distance: 'metric' },
    });
    expect(fixture.database.all(sql`SELECT key FROM settings ORDER BY key`)).toEqual([
      { key: 'other' },
      { key: 'units' },
    ]);
  });

  it('returns a frozen preference', async () => {
    await fixture.store.save({ weight: 'kg', distance: 'metric' });

    const loaded = await fixture.store.load();

    expect(loaded.ok && Object.isFrozen(loaded.value)).toBe(true);
  });

  it('fails both methods with settings.storageFailed when the database fails, never throwing', async () => {
    fixture.close();
    const failure = storageFailure(/\S/);

    expect(await fixture.store.save({ weight: 'kg', distance: 'metric' })).toEqual(failure);
    expect(await fixture.store.load()).toEqual(failure);
  });

  it.each([
    ['a value that is not JSON', 'kg', /JSON/],
    ['a value that is not an object', '[]', /not an object/],
    ['an unknown weight unit', '{"weight":"stone","distance":"metric"}', /weight unit "stone"/],
    ['a missing weight unit', '{"distance":"metric"}', /weight unit/],
    [
      'an unknown distance system',
      '{"weight":"kg","distance":"nautical"}',
      /distance system "nautical"/,
    ],
    ['a distance system that is not text', '{"weight":"kg","distance":3}', /distance system/],
  ])('reports %s as settings.storageFailed', async (_case, value, cause) => {
    storeRawValue(value);

    expect(await fixture.store.load()).toEqual(storageFailure(cause));
  });
});
