import type { GetWorkoutPlanError } from '@modules/routines';
import { domainError, type DomainError } from '@shared/domain/domain-error';

import type { InvalidSetLogError } from '../domain/set-log';
import type { UnknownSetLogError } from '../domain/set-log-book';

/** Expected failures of the workout use cases and cue ports (S3-11 to S3-14, ADR-006). */

/** A cue output failed natively; `details.output`: `audio` | `speech` | `haptics` | `keepAwake`. */
export type CueOutputError = DomainError<'workout.cueOutputFailed'>;

/** Another workout is still active (one at a time, A2). */
export type WorkoutAlreadyRunningError = DomainError<'workout.alreadyRunning'>;

export type StartWorkoutError = GetWorkoutPlanError | WorkoutAlreadyRunningError;

/** `logSet` for a step index without a completed set log is `workout.unknownSetLog` (domain). */
export type LogSetError = InvalidSetLogError | UnknownSetLogError;

export type { UnknownSetLogError };

export const workoutAlreadyRunning = (): WorkoutAlreadyRunningError =>
  domainError('workout.alreadyRunning', 'Another workout is still running.');

/** The native output behind a cue port. */
export type CueOutput = 'audio' | 'speech' | 'haptics' | 'keepAwake';

/** A cue output failed; `cause` (the native error) is kept for the log. */
export const cueOutputFailed = (output: CueOutput, cause?: unknown): CueOutputError =>
  domainError(
    'workout.cueOutputFailed',
    `The ${output} cue could not be played.`,
    cause === undefined ? { output } : { output, cause: String(cause) },
  );
