import { toSeconds } from '@shared/domain/duration';

import { aQuickSessionRecord, aSessionRecord, aSessionSummary } from './session-record.builder';

describe('session record builders (Sprint 4, ADR-007 §1)', () => {
  it('builds a completed demo-routine session with one completed and one skipped log', () => {
    const record = aSessionRecord();

    expect(record.routine?.name).toBe('Demo');
    expect(record.endReason).toBe('completed');
    expect(record.setLogs.map((log) => log.status)).toEqual(['completed', 'skipped']);
    expect(toSeconds(record.durations.total)).toBe(600);
    expect(toSeconds(record.durations.active)).toBe(570);
  });

  it('applies overrides and keeps the record frozen', () => {
    const record = aSessionRecord({ endReason: 'ended' });

    expect(record.endReason).toBe('ended');
    expect(Object.isFrozen(record)).toBe(true);
  });

  it('builds a quick workout without routine and without a work/rest split', () => {
    const record = aQuickSessionRecord();

    expect(record.routine).toBeNull();
    expect(record.durations.work).toBeNull();
    expect(record.durations.rest).toBeNull();
  });

  it('summarises a session for the History list', () => {
    const summary = aSessionSummary({ routineName: null, endedEarly: true });

    expect(summary).toMatchObject({ routineName: null, endedEarly: true, setCount: 1 });
    expect(toSeconds(summary.totalDuration)).toBe(600);
  });
});
