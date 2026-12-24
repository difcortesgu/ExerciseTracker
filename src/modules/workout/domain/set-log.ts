import type { Distance } from '@shared/domain/distance';
import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import { err, map, ok, type Result } from '@shared/domain/result';
import type { TrackedMetric } from '@shared/domain/tracked-metric';
import type { Weight } from '@shared/domain/weight';

import type { PlanNodeId, RoundPosition, TimelineExercise, WorkStep } from './timeline';
import { MAX_LOGGED_REPS, RPE_MAX, RPE_MIN, RPE_STEP } from './workout-constants';

/**
 * Set logs (S3-10, ADR-006 §T7): what the user records for one work step of the timeline. Field
 * names follow PLAN §3 SetLog so Sprint 4 persists them without reshaping: `exerciseId`,
 * `blockPath`/`rounds` (round), `setNumber` (setIndex, 1-based), `reps`, `weight`, `duration`
 * (durationSec, measured, never typed), `distance`, `rpe`, `restTaken` (restTakenSec),
 * `completedAt`. Canonical units (kg, m) at full precision; display units are presentation's.
 * One log per timeline step: a step played again after Back replaces its log (latest wins).
 *
 * Functions in this file:
 * - `loggedFieldsOf(trackedMetrics: readonly TrackedMetric[]): readonly LoggedField[]` — reps,
 *   weight, distance among the tracked metrics (canonical order), plus `rpe` always (Sprint 1 Q3);
 *   `time` is never a field (it comes from the timer).
 * - `validateSetLogValues(values: SetLogValues, fields: readonly LoggedField[]):
 *   Result<SetLogValues, InvalidSetLogError>` — reps whole 0–`MAX_LOGGED_REPS`; RPE
 *   `RPE_MIN`–`RPE_MAX` in `RPE_STEP`s; weight/distance are valid by construction (shared value
 *   objects); a value for a field not in `fields` is `notLogged`; **every** issue is reported.
 * - `completedSetLog(...)`, `skippedSetLog(...)` **factories** (frozen; the completed one
 *   validates against the fields of the step's exercise).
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

/**
 * Where the set comes from. `stepIndex` is the log's key inside its session: the timeline index
 * of a planned set, the logging order of an ad-hoc one (S4-15).
 */
export type SetLogOrigin = PlannedSetOrigin | AdHocSetOrigin;

/** A set of a routine's timeline step (PLAN §3 blockPath/round, setIndex). */
export interface PlannedSetOrigin {
  readonly kind: 'planned';
  readonly stepIndex: number;
  readonly exerciseStepId: PlanNodeId;
  readonly blockPath: readonly number[];
  readonly rounds: readonly RoundPosition[];
  readonly setNumber: number;
}

/** A set logged in a quick workout (S4-15, Q2): no routine, numbered per exercise. */
export interface AdHocSetOrigin {
  readonly kind: 'adHoc';
  readonly stepIndex: number;
  readonly setNumber: number;
}

export interface CompletedSetLog {
  readonly status: 'completed';
  readonly exerciseId: ExerciseId;
  readonly origin: SetLogOrigin;
  readonly values: SetLogValues;
  /** Actual work time from the timer, pauses excluded; `null` in a quick workout (no timer). */
  readonly duration: Duration | null;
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

/** No value entered: the start of every prefill (S3-10). */
export const EMPTY_SET_LOG_VALUES: SetLogValues = Object.freeze({
  reps: null,
  weight: null,
  distance: null,
  rpe: null,
});

/** Measured fields in canonical tracked-metric order (`TRACKED_METRICS`); `time` never. */
const MEASURED_FIELDS = Object.freeze(['weight', 'reps', 'distance'] as const);

/** Order in which validation reports issues (the sheet's field order). */
const VALIDATION_ORDER: readonly LoggedField[] = Object.freeze([
  'reps',
  'weight',
  'distance',
  'rpe',
]);

/** The fields a set of an exercise tracking `trackedMetrics` asks for; RPE always (Sprint 1 Q3). */
export function loggedFieldsOf(trackedMetrics: readonly TrackedMetric[]): readonly LoggedField[] {
  const tracked = new Set<TrackedMetric>(trackedMetrics);
  return Object.freeze([...MEASURED_FIELDS.filter((field) => tracked.has(field)), 'rpe']);
}

function repsIssue(reps: number): SetLogIssueReason | null {
  if (!Number.isInteger(reps)) return 'notWholeNumber';
  return reps < 0 || reps > MAX_LOGGED_REPS ? 'outOfRange' : null;
}

function rpeIssue(rpe: number): SetLogIssueReason | null {
  if (!Number.isFinite(rpe) || rpe < RPE_MIN || rpe > RPE_MAX) return 'outOfRange';
  return Number.isInteger((rpe - RPE_MIN) / RPE_STEP) ? null : 'notOnScale';
}

/** The reason each entered value is invalid; weight and distance are valid by construction. */
function valueIssues(
  values: SetLogValues,
): Readonly<Record<LoggedField, SetLogIssueReason | null>> {
  return {
    reps: values.reps === null ? null : repsIssue(values.reps),
    weight: null,
    distance: null,
    rpe: values.rpe === null ? null : rpeIssue(values.rpe),
  };
}

function invalidSetLog(issues: readonly SetLogIssue[]): InvalidSetLogError {
  return Object.freeze({
    ...domainError('workout.invalidSetLog', 'Some set values are not valid.'),
    issues: Object.freeze(issues),
  });
}

/** Validates entered values for `fields` and lists **every** issue (S3-10, Q10). */
export function validateSetLogValues(
  values: SetLogValues,
  fields: readonly LoggedField[],
): Result<SetLogValues, InvalidSetLogError> {
  const reasons = valueIssues(values);
  const issues = VALIDATION_ORDER.flatMap((field): SetLogIssue[] => {
    if (values[field] === null) return [];
    const reason = fields.includes(field) ? reasons[field] : 'notLogged';
    return reason === null ? [] : [Object.freeze({ field, reason })];
  });
  return issues.length === 0 ? ok(Object.freeze({ ...values })) : err(invalidSetLog(issues));
}

/** Where the set of `step` (timeline index `stepIndex`) comes from in the routine. */
function originOf(stepIndex: number, step: WorkStep): PlannedSetOrigin {
  return Object.freeze({
    kind: 'planned',
    stepIndex,
    exerciseStepId: step.exerciseStepId,
    blockPath: step.path,
    rounds: step.rounds,
    setNumber: step.set.number,
  });
}

export interface CompletedSetLogInput {
  readonly stepIndex: number;
  readonly step: WorkStep;
  readonly values: SetLogValues;
  readonly duration: Duration;
  readonly restTaken: Duration | null;
  readonly completedAt: Instant;
}

/** **Factory:** a completed set, its values validated for the step's exercise (S3-10). */
export function completedSetLog(
  input: CompletedSetLogInput,
): Result<CompletedSetLog, InvalidSetLogError> {
  const { stepIndex, step, duration, restTaken, completedAt } = input;
  const fields = loggedFieldsOf(step.exercise.trackedMetrics);
  return map(validateSetLogValues(input.values, fields), (values) =>
    Object.freeze({
      status: 'completed' as const,
      exerciseId: step.exercise.id,
      origin: originOf(stepIndex, step),
      values,
      duration,
      restTaken,
      completedAt,
    }),
  );
}

export interface SkippedSetLogInput {
  readonly stepIndex: number;
  readonly step: WorkStep;
  readonly completedAt: Instant;
}

/** **Factory:** a skipped work step, without values (Q6). */
export function skippedSetLog({ stepIndex, step, completedAt }: SkippedSetLogInput): SkippedSetLog {
  return Object.freeze({
    status: 'skipped',
    exerciseId: step.exercise.id,
    origin: originOf(stepIndex, step),
    completedAt,
  });
}

export interface AdHocSetLogInput {
  /** The logging order inside the quick workout. */
  readonly stepIndex: number;
  /** 1-based among the sets of this exercise. */
  readonly setNumber: number;
  readonly exercise: TimelineExercise;
  readonly values: SetLogValues;
  readonly completedAt: Instant;
}

/** **Factory:** a quick-workout set (S4-15, Q2), values validated; no timer, so no times. */
export function adHocSetLog(input: AdHocSetLogInput): Result<CompletedSetLog, InvalidSetLogError> {
  const fields = loggedFieldsOf(input.exercise.trackedMetrics);
  return map(validateSetLogValues(input.values, fields), (values) =>
    Object.freeze({
      status: 'completed' as const,
      exerciseId: input.exercise.id,
      origin: Object.freeze({
        kind: 'adHoc' as const,
        stepIndex: input.stepIndex,
        setNumber: input.setNumber,
      }),
      values,
      duration: null,
      restTaken: null,
      completedAt: input.completedAt,
    }),
  );
}
