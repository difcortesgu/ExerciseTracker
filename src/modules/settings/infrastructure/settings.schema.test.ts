import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { settings } from './settings.schema';

describe('settings schema (S2-14, ADR-005 §7)', () => {
  it('is a key-value table keyed by the setting name, values as JSON text', () => {
    const { name, columns } = getTableConfig(settings);

    expect(name).toBe('settings');
    expect(
      columns.map((column) => ({
        name: column.name,
        primary: column.primary,
        notNull: column.notNull,
      })),
    ).toEqual([
      { name: 'key', primary: true, notNull: true },
      { name: 'value', primary: false, notNull: true },
    ]);
  });
});
