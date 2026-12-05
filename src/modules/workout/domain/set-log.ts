import type { Distance } from '@shared/domain/distance';
import type { DomainError } from '@shared/domain/domain-error';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import type { Weight } from '@shared/domain/weight';

import type { PlanNodeId, RoundPosition } from './timeline';

/**
 * Set logs (S3-10, ADR-006 §T7): what the user records for one work step of the timeline. Field
 * names follow PLAN §3 SetLog so Sprint 4 persists them without reshaping: `exerciseId`,
 * `blockPath`/`rounds` (round), `setNumber` (setIndex, 1-based), `reps`, `weight`, `duration`
 * (durationSec, measured, never typed), `distance`, `rpe`, `restTaken` (restTakenSec),
 * `completedAt`. Canonical units (kg, m) at full precision; display units are presentation's.
 * One log per timeline step: a step played again after Back replaces its log (latest wins).
 *
 * Phase 2 (core-dev, test-first), in this file:
 * - `loggedFieldsOf(trackedMetrics: readonly TrackedMetric[]): readonly LoggedField[]` — reps,
 *   weight, distance among the tracked metrics (canonical order), plus `rpe` always (Sprint 1 Q3);
 *   `time` is never a field (it comes from the timer).
 * - `validateSetLogValues(values: SetLogValues, fields: readonly LoggedField[]):
 *   Result<SetLogValues, InvalidSetLogError>` — reps whole 0–`MAX_LOGGED_REPS`; RPE
 *   `RPE_MIN`–`RPE_MAX` in `RPE_STEP`s; weight/distance are valid by construction (shared value
 *   objects); a value for a field not in `fields` is `notLogged`; **every** issue is reported.
 * - `completedSetLog(...)`, `skippedSetLog(...)` factories (frozen; the completed one validates).
 */

/** A value the user can enter for a set (`time` is measured, never entered). */
export type LoggedField = 'reps' | 'weight' | 'distance' | 'rpe';

/** Entered or prefilled values; `null` = empty or not logged for this exercise. */
export interface SetLogValues {
  readonly reps: number | null;
  readonly weight: Weight | null;
  readonly distance: Distance | null;
  readonly rpe: number | null;
}

/** Where the set comes from in the routine (PLAN §3 blockPath/round, setIndex). */
export interface SetLogOrigin {
  readonly stepIndex: number;
  readonly exerciseStepId: PlanNodeId;
  readonly blockPath: readonly number[];
  readonly rounds: readonly RoundPosition[];
  readonly setNumber: number;
}

export interface CompletedSetLog {
  readonly status: 'completed';
  readonly exerciseId: ExerciseId;
  readonly origin: SetLogOrigin;
  readonly values: SetLogValues;
  /** Actual work time from the timer, pauses excluded. */
  readonly duration: Duration;
  /** Actual time of the rest step right after this set; `null` if none or not over yet. */
  readonly restTaken: Duration | null;
  readonly completedAt: Instant;
}

/** A skipped work step: no values (Q6). */
export interface SkippedSetLog {
  readonly status: 'skipped';
  readonly exerciseId: ExerciseId;
  readonly origin: SetLogOrigin;
  readonly completedAt: Instant;
}

export type SetLog = CompletedSetLog | SkippedSetLog;

export type SetLogIssueReason = 'notWholeNumber' | 'outOfRange' | 'notOnScale' | 'notLogged';

export interface SetLogIssue {
  readonly field: LoggedField;
  readonly reason: SetLogIssueReason;
}

/** Invalid entered values; lists every invalid field (S3-10, S3-19 shows them by field). */
export interface InvalidSetLogError extends DomainError<'workout.invalidSetLog'> {
  readonly issues: readonly SetLogIssue[];
}
