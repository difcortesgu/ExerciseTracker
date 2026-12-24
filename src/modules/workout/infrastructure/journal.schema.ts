import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Tables of the workout journal (S4-09, ADR-007 §3), owned by the workout module: at most one row
 * in `workout_journal` (the header of the workout in progress, JSON from `journal-codec.ts`, with
 * its format version) and its append-only entries in `seq` order. Persistence model only; the
 * codec maps JSON ⇄ domain values.
 */
export const workoutJournal = sqliteTable('workout_journal', {
  /** Always `JOURNAL_ROW_ID`: there is one workout in progress at most. */
  id: integer('id').primaryKey(),
  version: integer('version').notNull(),
  header: text('header').notNull(),
});

export const workoutJournalEntries = sqliteTable('workout_journal_entries', {
  seq: integer('seq').primaryKey({ autoIncrement: true }),
  /** The entry type, for diagnostics; the payload holds the whole entry. */
  type: text('type').notNull(),
  payload: text('payload').notNull(),
});

export const JOURNAL_ROW_ID = 1;
