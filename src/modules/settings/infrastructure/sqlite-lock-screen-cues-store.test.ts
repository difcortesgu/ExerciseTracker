import { sql } from 'drizzle-orm';

import { describeLockScreenCuesStoreContract } from '@test/contracts/settings/lock-screen-cues-store.contract';
import {
  createSqliteLockScreenCuesStore,
  runRawSql,
  type SqliteStoreFixture,
} from '@test/support/sqlite-module-stores';

import type { SqliteLockScreenCuesStore } from './sqlite-lock-screen-cues-store';

describeLockScreenCuesStoreContract('SqliteLockScreenCuesStore', {
  create: async () => (await createSqliteLockScreenCuesStore()).store,
});

describe('SqliteLockScreenCuesStore (S4-13b, ADR-007 §1)', () => {
  let fixture: SqliteStoreFixture<SqliteLockScreenCuesStore>;

  beforeEach(async () => {
    fixture = await createSqliteLockScreenCuesStore();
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

  it('stores the choice as JSON under the key "lockScreenCues", in one row', async () => {
    await fixture.store.save(true);
    await fixture.store.save(false);

    expect(fixture.database.all(sql`SELECT key, value FROM settings`)).toEqual([
      { key: 'lockScreenCues', value: 'false' },
    ]);
  });

  it.each([
    ['not JSON', '{', /JSON/],
    ['not a boolean', '"yes"', /boolean/],
  ])('reports a stored value that is %s as settings.storageFailed', async (_case, value, cause) => {
    runRawSql(
      fixture.database,
      `INSERT INTO settings (key, value) VALUES ('lockScreenCues', '${value}')`,
    );

    expect(await fixture.store.load()).toEqual(storageFailure(cause));
  });

  it('fails with settings.storageFailed when the database fails, never throwing', async () => {
    fixture.close();

    expect(await fixture.store.load()).toEqual(storageFailure(/\S/));
    expect(await fixture.store.save(true)).toEqual(storageFailure(/\S/));
  });
});
