import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { ExerciseId, RoutineId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { LastSessionLogs } from '../../domain/last-session-logs';

/** Which saved logs the prefill may use (Q7). */
export interface LastSessionQuery {
  /** `null` for a quick workout: only the per-exercise fallback applies. */
  readonly routineId: RoutineId | null;
  readonly exerciseIds: readonly ExerciseId[];
}

/**
 * Port (ADR-007 §4, S4-10): the logs `LastSessionPrefill` reads. Declared by workout, implemented
 * by `history`'s `FindLastSessionLogs` use case (bound at the composition root; same reason as
 * `SessionRecorder`). A failure is logged by the caller and the workout starts without
 * last-session prefill (never blocks a start). Contract: never throws or rejects.
 */
export type LastSessionLookup = (
  query: LastSessionQuery,
) => Promise<Result<LastSessionLogs, DomainError>>;

export const LastSessionLookupToken = createToken<LastSessionLookup>('workout.LastSessionLookup');
