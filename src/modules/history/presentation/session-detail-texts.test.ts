import { aSessionRecord } from '@test/builders/session-record.builder';
import { aCompletedSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';

import { logTimesText, outcomeText, setLabel, totalLines } from './session-detail-texts';

describe('session detail texts (S4-17)', () => {
  it('says how the workout ended', () => {
    expect(outcomeText(aSessionRecord({ endReason: 'completed' }))).toBe('Completed');
    expect(outcomeText(aSessionRecord({ endReason: 'ended' }))).toBe('Ended early');
  });

  it('lists total, active, work and rest time of a routine workout', () => {
    expect(totalLines(aSessionRecord())).toEqual([
      { label: 'Total time', value: '10 min' },
      { label: 'Active time', value: '9 min 30 s' },
      { label: 'Work time', value: '6 min 40 s' },
      { label: 'Rest time', value: '2 min 50 s' },
    ]);
  });

  it('leaves out work and rest time when there are none (quick workout)', () => {
    const record = aSessionRecord({
      durations: { ...aSessionRecord().durations, work: null, rest: null },
    });

    expect(totalLines(record).map(({ label }) => label)).toEqual(['Total time', 'Active time']);
  });

  it('shows the actual work time and the rest taken of a completed set', () => {
    const log = aCompletedSetLog({ durationSeconds: 35, restTakenSeconds: 90 });

    expect(logTimesText(log)).toBe('Work 35 s · Rest 1 min 30 s');
  });

  it('shows only the work time when no rest followed, and nothing for a skipped set', () => {
    expect(logTimesText(aCompletedSetLog({ durationSeconds: 35, restTakenSeconds: null }))).toBe(
      'Work 35 s',
    );
    expect(logTimesText(aSkippedSetLog())).toBeNull();
  });

  it('labels a set by its number', () => {
    expect(setLabel(aCompletedSetLog())).toBe('Set 1');
  });
});
