import type {
  CompletedSetLogEntry,
  SetLogEntry,
} from '@modules/workout/application/session/workout-snapshot';
import {
  adHocSetLog,
  completedSetLog,
  EMPTY_SET_LOG_VALUES,
  loggedFieldsOf,
  skippedSetLog,
  type CompletedSetLog,
  type SetLog,
  type SetLogValues,
  type SkippedSetLog,
} from '@modules/workout/domain/set-log';
import type { TimelineExercise, WorkStep } from '@modules/workout/domain/timeline';
import { instantFromEpochMilliseconds, type Instant } from '@shared/domain/instant';

import { unwrap } from '../support/unwrap';

import { seconds } from './builder-support';
import { aRepsWorkStep, aTimelineExercise } from './timeline.builder';

/**
 * Builders of set logs (S3-10) and of the snapshot's set log entries (S3-19, S3-20), created
 * through the domain factories (values validated). Default: set 1 of "Bodyweight Squat" (12 reps)
 * at timeline index 3, as in the demo.
 */

/** 2026-01-01T00:01:00.000Z, one minute after the `FakeClock` default. */
const DEFAULT_COMPLETED_AT = 1_767_225_660_000;

interface SetLogOptions {
  readonly stepIndex?: number;
  readonly step?: WorkStep;
  readonly completedAt?: Instant;
}

const at = (instant: Instant | undefined): Instant =>
  instant ?? unwrap(instantFromEpochMilliseconds(DEFAULT_COMPLETED_AT));

export const aCompletedSetLog = (
  options: SetLogOptions & {
    readonly values?: Partial<SetLogValues>;
    readonly durationSeconds?: number;
    readonly restTakenSeconds?: number | null;
  } = {},
): CompletedSetLog => {
  const restTaken = options.restTakenSeconds ?? null;
  return unwrap(
    completedSetLog({
      stepIndex: options.stepIndex ?? 3,
      step: options.step ?? aRepsWorkStep(),
      values: { ...EMPTY_SET_LOG_VALUES, reps: 12, ...options.values },
      duration: seconds(options.durationSeconds ?? 35),
      restTaken: restTaken === null ? null : seconds(restTaken),
      completedAt: at(options.completedAt),
    }),
  );
};

export const aSkippedSetLog = (options: SetLogOptions = {}): SkippedSetLog =>
  skippedSetLog({
    stepIndex: options.stepIndex ?? 3,
    step: options.step ?? aRepsWorkStep(),
    completedAt: at(options.completedAt),
  });

/** The snapshot entry of `log` for `step` (fields from the step's exercise). */
export const aSetLogEntry = (
  step: WorkStep = aRepsWorkStep(),
  log: SetLog = aCompletedSetLog({ step }),
): SetLogEntry =>
  Object.freeze({
    stepIndex: log.origin.stepIndex,
    step,
    fields: loggedFieldsOf(step.exercise.trackedMetrics),
    log,
  });

/** An entry for the log sheet (a completed set). */
export const aCompletedSetLogEntry = (
  step: WorkStep = aRepsWorkStep(),
  log: CompletedSetLog = aCompletedSetLog({ step }),
): CompletedSetLogEntry => Object.freeze({ ...aSetLogEntry(step, log), log });

/** A quick-workout set (S4-15): set `setNumber` of `exercise` (Pushups, reps), logged `stepIndex`-th. */
export const anAdHocSetLog = (
  options: {
    readonly stepIndex?: number;
    readonly setNumber?: number;
    readonly exercise?: TimelineExercise;
    readonly values?: Partial<SetLogValues>;
    readonly completedAt?: Instant;
  } = {},
): CompletedSetLog =>
  unwrap(
    adHocSetLog({
      stepIndex: options.stepIndex ?? 0,
      setNumber: options.setNumber ?? 1,
      exercise: options.exercise ?? aTimelineExercise(),
      values: { ...EMPTY_SET_LOG_VALUES, reps: 15, ...options.values },
      completedAt: at(options.completedAt),
    }),
  );
