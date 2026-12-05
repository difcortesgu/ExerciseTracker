import type { GetWorkoutPlanError } from '@modules/routines';
import type { DomainError } from '@shared/domain/domain-error';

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
