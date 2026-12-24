import type { GetWorkoutPlanError } from '@modules/routines';
import { domainError, type DomainError } from '@shared/domain/domain-error';

import type { InvalidSetLogError } from '../domain/set-log';
import type { UnknownSetLogError } from '../domain/set-log-book';

import type { JournalStorageError } from './ports/journal-store';

/** Expected failures of the workout use cases and cue ports (S3-11 to S3-14, ADR-006). */

/** A cue output failed natively; `details.output`: `audio` | `speech` | `haptics` | `keepAwake`. */
export type CueOutputError = DomainError<'workout.cueOutputFailed'>;

/** Another workout is still active (one at a time, A2). */
export type WorkoutAlreadyRunningError = DomainError<'workout.alreadyRunning'>;

/**
 * A journal (readable or corrupt) still holds an unfinished workout: it has to be resumed, saved
 * or discarded before another one starts, so a start never overwrites it (R2).
 */
export type UnfinishedWorkoutError = DomainError<'workout.unfinishedWorkout'>;

/** Why no new workout may start: another one is running or unfinished, or the journal is unreadable. */
export type StartRefusedError =
  WorkoutAlreadyRunningError | UnfinishedWorkoutError | JournalStorageError;

export type StartWorkoutError = GetWorkoutPlanError | StartRefusedError;

/** `logSet` for a step index without a completed set log is `workout.unknownSetLog` (domain). */
export type LogSetError = InvalidSetLogError | UnknownSetLogError;

export type { UnknownSetLogError };

export const workoutAlreadyRunning = (): WorkoutAlreadyRunningError =>
  domainError('workout.alreadyRunning', 'Another workout is still running.');

export const unfinishedWorkout = (): UnfinishedWorkoutError =>
  domainError(
    'workout.unfinishedWorkout',
    'An unfinished workout must be resumed or discarded first.',
  );

/** The native output behind a cue port. */
export type CueOutput = 'audio' | 'speech' | 'haptics' | 'keepAwake';

/** A cue output failed; `cause` (the native error) is kept for the log. */
export const cueOutputFailed = (output: CueOutput, cause?: unknown): CueOutputError =>
  domainError(
    'workout.cueOutputFailed',
    `The ${output} cue could not be played.`,
    cause === undefined ? { output } : { output, cause: String(cause) },
  );
