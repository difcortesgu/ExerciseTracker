import type { SetLog } from './set-log';

/**
 * What `LastSessionPrefill` (S4-10, ADR-007 §4) reads, loaded once per workout before it starts
 * (Q7) and carried in the `PrefillContext` (`lastSession`), so the prefill chain stays
 * a static list of stateless strategies bound at the composition root.
 *
 * - `sameRoutine`: the set logs of the newest saved session of the same routine (matched to the
 *   current step by exercise step id, rounds and set number); empty for a quick workout.
 * - `sameExercise`: for each exercise of the workout, the completed logs of the newest saved
 *   session that contains it (fallback, matched by exercise and set number).
 *
 * Skipped logs are kept here; the strategy ignores them (they provide no values).
 */
export interface LastSessionLogs {
  readonly sameRoutine: readonly SetLog[];
  readonly sameExercise: readonly SetLog[];
}

/** No saved session to prefill from (first workout, quick workout without history, or a failed lookup). */
export const EMPTY_LAST_SESSION: LastSessionLogs = Object.freeze({
  sameRoutine: Object.freeze([]),
  sameExercise: Object.freeze([]),
});
