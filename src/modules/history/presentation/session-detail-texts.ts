import type { SessionRecord, SetLog } from '@modules/workout';
import { toSeconds, type Duration } from '@shared/domain/duration';
import { formatDurationProse } from '@shared/ui';

import { ENDED_EARLY } from './history-texts';

/** Texts of the session detail (S4-17): every number comes from the saved record. */

const COMPLETED = 'Completed';
const TIMES_SEPARATOR = ' · ';

export interface DetailTotal {
  readonly label: string;
  readonly value: string;
}

const prose = (duration: Duration): string => formatDurationProse(toSeconds(duration));

export const outcomeText = ({ endReason }: SessionRecord): string =>
  endReason === 'ended' ? ENDED_EARLY : COMPLETED;

/** Total and active time, plus work and rest time when the workout had a timer plan. */
export function totalLines({ durations }: SessionRecord): readonly DetailTotal[] {
  return [
    { label: 'Total time', value: prose(durations.total) },
    { label: 'Active time', value: prose(durations.active) },
    ...(durations.work === null ? [] : [{ label: 'Work time', value: prose(durations.work) }]),
    ...(durations.rest === null ? [] : [{ label: 'Rest time', value: prose(durations.rest) }]),
  ];
}

/** "Work 35 s · Rest 1 min": the actual times of a completed set; `null` for a skipped one. */
export function logTimesText(log: SetLog): string | null {
  if (log.status === 'skipped') return null;
  return [
    // A quick-workout set has no timer time (S4-15).
    ...(log.duration === null ? [] : [`Work ${prose(log.duration)}`]),
    ...(log.restTaken === null ? [] : [`Rest ${prose(log.restTaken)}`]),
  ].join(TIMES_SEPARATOR);
}

export const setLabel = (log: SetLog): string => `Set ${log.origin.setNumber}`;
