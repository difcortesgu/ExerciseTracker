import { aSessionSummary } from '@test/builders/session-record.builder';
import { unwrap } from '@test/support/unwrap';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { durationFromSeconds } from '@shared/domain/duration';

import {
  QUICK_WORKOUT_NAME,
  sessionDateText,
  sessionRowLabel,
  sessionTitle,
} from './history-texts';

/** 2026-03-15T12:00:00Z: the same calendar day in every time zone. */
const NOON = unwrap(instantFromEpochMilliseconds(1_773_576_000_000));

describe('history texts (S4-16)', () => {
  it('names a routine session by its routine and a quick workout "Quick workout"', () => {
    expect(sessionTitle(aSessionSummary({ routineName: 'Legs' }))).toBe('Legs');
    expect(sessionTitle(aSessionSummary({ routineName: null }))).toBe(QUICK_WORKOUT_NAME);
  });

  it('shows the date with weekday, day, month and year', () => {
    expect(sessionDateText(NOON)).toMatch(/15/);
    expect(sessionDateText(NOON)).toMatch(/Mar/);
    expect(sessionDateText(NOON)).toMatch(/2026/);
  });

  it('reads a row as name, date, duration and set count', () => {
    const label = sessionRowLabel(
      aSessionSummary({
        routineName: 'Legs',
        startedAt: NOON,
        totalDuration: unwrap(durationFromSeconds(2700)),
        setCount: 12,
      }),
    );

    expect(label).toBe(`Legs, ${sessionDateText(NOON)}, 45 min, 12 sets`);
  });

  it('uses the singular for one set and adds "ended early" when it was', () => {
    const label = sessionRowLabel(
      aSessionSummary({
        routineName: 'Legs',
        startedAt: NOON,
        totalDuration: unwrap(durationFromSeconds(90)),
        setCount: 1,
        endedEarly: true,
      }),
    );

    expect(label).toBe(`Legs, ${sessionDateText(NOON)}, 1 min 30 s, 1 set, ended early`);
  });
});
