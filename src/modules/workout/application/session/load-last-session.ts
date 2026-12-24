import type { Logger } from '@shared/application/logger';
import type { RoutineId } from '@shared/domain/ids';

import { EMPTY_LAST_SESSION, type LastSessionLogs } from '../../domain/last-session-logs';
import type { Timeline } from '../../domain/timeline';
import type { LastSessionLookup } from '../ports/last-session-lookup';

/**
 * Loads what `LastSessionPrefill` reads, once per workout before it starts (S4-10, ADR-007 §4):
 * the routine's newest session and the newest logs of every exercise of the timeline. A failure
 * is logged and means "no last session": it never blocks a start.
 */
export async function loadLastSession(
  lookup: LastSessionLookup,
  logger: Logger,
  routineId: RoutineId | null,
  timeline: Timeline,
): Promise<LastSessionLogs> {
  const exerciseIds = [
    ...new Set(timeline.steps.flatMap((step) => ('exercise' in step ? [step.exercise.id] : []))),
  ];
  const found = await lookup({ routineId, exerciseIds });
  if (found.ok) return found.value;
  logger.warn('The last session could not be read; sets are not prefilled from it.', {
    code: found.error.code,
  });
  return EMPTY_LAST_SESSION;
}
