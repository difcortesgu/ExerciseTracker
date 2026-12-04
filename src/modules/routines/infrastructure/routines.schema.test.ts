import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { routines } from './routines.schema';

describe('routines schema (S2-10, ADR-005 §4)', () => {
  it('stores one row per routine with its versioned JSON document', () => {
    const { name, columns } = getTableConfig(routines);

    expect(name).toBe('routines');
    expect(
      columns.map((column) => ({
        name: column.name,
        primary: column.primary,
        notNull: column.notNull,
      })),
    ).toEqual([
      { name: 'id', primary: true, notNull: true },
      { name: 'name', primary: false, notNull: true },
      { name: 'notes', primary: false, notNull: true },
      { name: 'document', primary: false, notNull: true },
      { name: 'document_version', primary: false, notNull: true },
      { name: 'updated_at', primary: false, notNull: true },
    ]);
  });

  it('indexes the last-updated instant (list order)', () => {
    const { indexes } = getTableConfig(routines);

    expect(indexes.map(({ config }) => config.name)).toEqual(['routines_updated_at_idx']);
  });
});
