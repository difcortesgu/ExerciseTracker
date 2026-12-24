import { toSeconds } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';
import { countText, formatDurationProse } from '@shared/ui';

import type { SessionSummary } from '../application/history-dtos';

/** Texts of the History list (S4-16): plain English, built from the summary only. */

export const QUICK_WORKOUT_NAME = 'Quick workout';
export const ENDED_EARLY = 'Ended early';

export const sessionTitle = ({ routineName }: SessionSummary): string =>
  routineName ?? QUICK_WORKOUT_NAME;

/** "Sun, 15 Mar 2026" in the phone's language. */
export function sessionDateText(startedAt: Instant): string {
  return new Date(startedAt).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const durationText = (summary: SessionSummary): string =>
  formatDurationProse(toSeconds(summary.totalDuration));

export const setCountText = ({ setCount }: SessionSummary): string => countText(setCount, 'set');

/** The row read out as one phrase: "Legs, Sun, 15 Mar 2026, 45 min, 12 sets, ended early". */
export function sessionRowLabel(summary: SessionSummary): string {
  return [
    sessionTitle(summary),
    sessionDateText(summary.startedAt),
    durationText(summary),
    setCountText(summary),
    ...(summary.endedEarly ? [ENDED_EARLY.toLowerCase()] : []),
  ].join(', ');
}
