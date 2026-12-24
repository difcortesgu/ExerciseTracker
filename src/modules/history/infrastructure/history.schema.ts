import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Tables owned by the history module (S4-07, ADR-007 §1): one row per saved session and one per
 * set log, values as columns (not a JSON blob) so Sprint 5 statistics can aggregate in SQL.
 * Canonical units only (epoch ms, ms, kg, m). SQLite foreign keys are off in this app, so the
 * adapter deletes a session's logs itself, in the same transaction. Persistence model only:
 * `session-row-mapper.ts` maps rows ⇄ domain (Data Mapper); these types never leave infrastructure.
 */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    /** `null` for a quick workout. */
    routineId: text('routine_id'),
    routineName: text('routine_name'),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at').notNull(),
    /** `completed` | `ended`. */
    endReason: text('end_reason').notNull(),
    totalMs: integer('total_ms').notNull(),
    activeMs: integer('active_ms').notNull(),
    /** `null` for a quick workout (no timer plan). */
    workMs: integer('work_ms'),
    restMs: integer('rest_ms'),
  },
  (table) => [
    index('sessions_started_at_id_idx').on(table.startedAt, table.id),
    index('sessions_routine_id_started_at_idx').on(table.routineId, table.startedAt),
  ],
);

export const sessionSetLogs = sqliteTable(
  'session_set_logs',
  {
    sessionId: text('session_id').notNull(),
    stepIndex: integer('step_index').notNull(),
    /** `completed` | `skipped`. */
    status: text('status').notNull(),
    exerciseId: text('exercise_id').notNull(),
    /** `planned` (a timeline step) | `adHoc` (a quick workout set). */
    originKind: text('origin_kind').notNull(),
    exerciseStepId: text('exercise_step_id'),
    /** JSON list of child indices. */
    blockPath: text('block_path'),
    /** JSON list of `{ blockId, number, of }`. */
    rounds: text('rounds'),
    setNumber: integer('set_number').notNull(),
    reps: integer('reps'),
    weightKg: real('weight_kg'),
    distanceM: real('distance_m'),
    rpe: real('rpe'),
    durationMs: integer('duration_ms'),
    restTakenMs: integer('rest_taken_ms'),
    completedAt: integer('completed_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.stepIndex] }),
    index('session_set_logs_exercise_id_completed_at_idx').on(table.exerciseId, table.completedAt),
  ],
);

export type SessionRow = typeof sessions.$inferSelect;
export type SessionSetLogRow = typeof sessionSetLogs.$inferSelect;
