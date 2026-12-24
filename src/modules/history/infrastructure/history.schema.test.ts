import { getTableConfig } from 'drizzle-orm/sqlite-core';

import { sessions, sessionSetLogs } from './history.schema';

const columnsOf = (table: Parameters<typeof getTableConfig>[0]) =>
  getTableConfig(table).columns.map(({ name, notNull }) => ({ name, notNull }));

describe('history schema (S4-07, ADR-007 §1)', () => {
  it('stores one row per session with its measured times in canonical units', () => {
    expect(getTableConfig(sessions).name).toBe('sessions');
    expect(columnsOf(sessions)).toEqual([
      { name: 'id', notNull: true },
      { name: 'routine_id', notNull: false },
      { name: 'routine_name', notNull: false },
      { name: 'started_at', notNull: true },
      { name: 'ended_at', notNull: true },
      { name: 'end_reason', notNull: true },
      { name: 'total_ms', notNull: true },
      { name: 'active_ms', notNull: true },
      { name: 'work_ms', notNull: false },
      { name: 'rest_ms', notNull: false },
    ]);
  });

  it('indexes the newest-first list and the prefill by routine', () => {
    expect(getTableConfig(sessions).indexes.map(({ config }) => config.name)).toEqual([
      'sessions_started_at_id_idx',
      'sessions_routine_id_started_at_idx',
    ]);
  });

  it('stores one row per set log keyed by session and step index, values as columns', () => {
    const config = getTableConfig(sessionSetLogs);

    expect(config.name).toBe('session_set_logs');
    expect(config.primaryKeys.map((key) => key.columns.map(({ name }) => name))).toEqual([
      ['session_id', 'step_index'],
    ]);
    expect(columnsOf(sessionSetLogs)).toEqual([
      { name: 'session_id', notNull: true },
      { name: 'step_index', notNull: true },
      { name: 'status', notNull: true },
      { name: 'exercise_id', notNull: true },
      { name: 'origin_kind', notNull: true },
      { name: 'exercise_step_id', notNull: false },
      { name: 'block_path', notNull: false },
      { name: 'rounds', notNull: false },
      { name: 'set_number', notNull: true },
      { name: 'reps', notNull: false },
      { name: 'weight_kg', notNull: false },
      { name: 'distance_m', notNull: false },
      { name: 'rpe', notNull: false },
      { name: 'duration_ms', notNull: false },
      { name: 'rest_taken_ms', notNull: false },
      { name: 'completed_at', notNull: true },
    ]);
  });

  it('indexes the per-exercise prefill fallback', () => {
    expect(getTableConfig(sessionSetLogs).indexes.map(({ config }) => config.name)).toEqual([
      'session_set_logs_exercise_id_completed_at_idx',
    ]);
  });
});
