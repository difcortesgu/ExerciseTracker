import type { GetWorkoutPlanError } from '@modules/routines';
import { domainError, type DomainError } from '@shared/domain/domain-error';

import type { InvalidSetLogError } from '../domain/set-log';

/** Expected failures of the workout use cases and cue ports (S3-11 to S3-14, ADR-006). */

/** A cue output failed natively; `details.output`: `audio` | `speech` | `haptics` | `keepAwake`. */
export type CueOutputError = DomainError<'workout.cueOutputFailed'>;

/** Another workout is still active (one at a time, A2). */
export type WorkoutAlreadyRunningError = DomainError<'workout.alreadyRunning'>;

/** `logSet` for a step index that has no set log (not a work step, or not completed yet). */
export type UnknownSetLogError = DomainError<'workout.unknownSetLog'>;

export type StartWorkoutError = GetWorkoutPlanError | WorkoutAlreadyRunningError;

export type LogSetError = InvalidSetLogError | UnknownSetLogError;

export const workoutAlreadyRunning = (): WorkoutAlreadyRunningError =>
  domainError('workout.alreadyRunning', 'Another workout is still running.');

export const unknownSetLog = (stepIndex: number): UnknownSetLogError =>
  domainError('workout.unknownSetLog', `There is no completed set log for step ${stepIndex}.`, {
    stepIndex,
  });

/** The native output behind a cue port. */
export type CueOutput = 'audio' | 'speech' | 'haptics' | 'keepAwake';

/** A cue output failed; `cause` (the native error) is kept for the log. */
export const cueOutputFailed = (output: CueOutput, cause?: unknown): CueOutputError =>
  domainError(
    'workout.cueOutputFailed',
    `The ${output} cue could not be played.`,
    cause === undefined ? { output } : { output, cause: String(cause) },
  );
