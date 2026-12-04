import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Table owned by the settings module (S2-14, ADR-005 §7): one row per setting, its value as JSON
 * text, so later settings (Sprint 6) are new keys, not new tables. Persistence model only; the
 * adapters map values to domain types, and these Drizzle types never leave infrastructure.
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export type SettingRow = typeof settings.$inferSelect;
