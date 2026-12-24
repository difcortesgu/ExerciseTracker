import type { SessionSummary } from '@modules/history/application/history-dtos';
import type { SessionRecord } from '@modules/workout/domain/session-record';
import { parseRoutineId, parseSessionId } from '@shared/domain/ids';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';

import { unwrap } from '../support/unwrap';

import { seconds } from './builder-support';
import { aCompletedSetLog, anAdHocSetLog, aSkippedSetLog } from './set-log.builder';

/**
 * Builders of saved sessions (Sprint 4, ADR-007 §1) and of the History list row. Default: the
 * "Demo" routine, started at the `FakeClock` default (2026-01-01T00:00Z), 10 min total, 30 s
 * paused, with one completed and one skipped log. Values are frozen like the domain's.
 */

const STARTED_AT = 1_767_225_600_000;

export const aSessionRecord = (overrides: Partial<SessionRecord> = {}): SessionRecord =>
  Object.freeze({
    id: unwrap(parseSessionId('session-1')),
    routine: Object.freeze({ id: unwrap(parseRoutineId('routine-demo')), name: 'Demo' }),
    startedAt: unwrap(instantFromEpochMilliseconds(STARTED_AT)),
    endedAt: unwrap(instantFromEpochMilliseconds(STARTED_AT + 600_000)),
    endReason: 'completed',
    durations: Object.freeze({
      total: seconds(600),
      active: seconds(570),
      work: seconds(400),
      rest: seconds(170),
    }),
    setLogs: Object.freeze([aCompletedSetLog({ stepIndex: 3 }), aSkippedSetLog({ stepIndex: 5 })]),
    ...overrides,
  });

/** A quick workout (Q2): no routine, no work/rest split, two ad-hoc Pushups sets. */
export const aQuickSessionRecord = (overrides: Partial<SessionRecord> = {}): SessionRecord =>
  aSessionRecord({
    id: unwrap(parseSessionId('session-quick-1')),
    routine: null,
    durations: Object.freeze({ total: seconds(600), active: seconds(600), work: null, rest: null }),
    setLogs: Object.freeze([
      anAdHocSetLog({ stepIndex: 0, setNumber: 1 }),
      anAdHocSetLog({ stepIndex: 1, setNumber: 2, values: { reps: 12 } }),
    ]),
    ...overrides,
  });

/** The History list row of the default record. */
export const aSessionSummary = (overrides: Partial<SessionSummary> = {}): SessionSummary => {
  const record = aSessionRecord();
  return Object.freeze({
    id: record.id,
    routineName: 'Demo',
    startedAt: record.startedAt,
    totalDuration: record.durations.total,
    setCount: 1,
    endedEarly: false,
    ...overrides,
  });
};
