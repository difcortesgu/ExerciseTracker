import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Table owned by the routines module (S2-10, ADR-005 §4): one row per routine, the whole tree as a
 * versioned JSON document (an aggregate always loaded and saved whole, any depth, drafts included).
 * Persistence model only: `routine-row-mapper.ts` maps rows ⇄ domain (Data Mapper); these Drizzle
 * types never leave infrastructure. Changing it means a new `npm run db:generate` migration.
 */
export const routines = sqliteTable(
  'routines',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    notes: text('notes').notNull(),
    /** The tree (`routine-document.ts`), JSON with explicit units in its keys. */
    document: text('document').notNull(),
    /** Format version of `document`; upgraded on read when a later version exists. */
    documentVersion: integer('document_version').notNull(),
    /** Epoch milliseconds from the `Clock` port. */
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('routines_updated_at_idx').on(table.updatedAt)],
);

export type RoutineRow = typeof routines.$inferSelect;
