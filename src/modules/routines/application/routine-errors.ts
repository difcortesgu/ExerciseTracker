import type { ExerciseLibraryError } from '@modules/exercises';
import type { DomainError } from '@shared/domain/domain-error';

import type { RoutineDetailsError } from '../domain/routine-details';
import type { RoutineIssue } from '../domain/routine-readiness';

import type { RoutineStorageError } from './routine-repository';

/** Expected failures of the routines use cases (S2-11 to S2-13). */
export type RoutineNotFoundError = DomainError<'routines.notFound'>;

/** Reading one routine by id. */
export type RoutineLookupError = RoutineNotFoundError | RoutineStorageError;

/** Resolving the exercises a routine refers to (exercises public API, S2-12). */
export type RoutineExercisesError = ExerciseLibraryError;

/** Listing routines needs storage and the exercises (readiness of each routine). */
export type ListRoutinesError = RoutineStorageError | RoutineExercisesError;

/** Saving: name/notes too long, exercises could not be resolved, or storage failed. */
export type SaveRoutineError = RoutineDetailsError | RoutineExercisesError | RoutineStorageError;

/** Creating a step for a picked exercise that no longer exists at all (race with corrupt data). */
export type CreateExerciseStepError =
  DomainError<'routines.unknownExercise'> | RoutineExercisesError;

/** The routine is a Draft: it cannot be played (PLAN §3); `issues` as the editor shows them. */
export interface RoutineNotReadyError extends DomainError<'routines.notReady'> {
  readonly issues: readonly RoutineIssue[];
}

/** Building the workout plan of a routine (S3-03). */
export type GetWorkoutPlanError = RoutineLookupError | RoutineNotReadyError | RoutineExercisesError;
