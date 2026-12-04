import type { ExerciseLibraryError } from '@modules/exercises';

import type { RoutineDetailsError } from '../domain/routine-details';
import type { RoutineStorageError } from '../application/routine-repository';
import type { CreateExerciseStepError, RoutineNotFoundError } from '../application/routine-errors';

/**
 * Presenter of the routines use-case failures (S2-16, S2-17): one readable sentence per code;
 * technical details stay in the log (the use cases log them). Field issues (name too long) are
 * shown next to their field with the domain's message instead.
 */
type RoutineErrorCode =
  | RoutineStorageError['code']
  | RoutineNotFoundError['code']
  | RoutineDetailsError['code']
  | CreateExerciseStepError['code']
  | ExerciseLibraryError['code'];

const ROUTINE_ERROR_MESSAGES: Readonly<Record<RoutineErrorCode, string>> = {
  'routines.storageFailed': 'Your routines could not be read or saved on this phone. Try again.',
  'routines.notFound': 'This routine does not exist any more.',
  'routines.invalidDetails': 'Check the name and notes.',
  'routines.unknownExercise': 'This exercise does not exist any more. Choose another one.',
  'exercises.seedAssetInvalid': 'The exercise library could not be read. Try again.',
  'exercises.seedFailed': 'The exercise library could not be prepared on this phone. Try again.',
  'exercises.storageFailed': 'Your exercises could not be read on this phone. Try again.',
};

export function routineErrorMessage(error: { readonly code: RoutineErrorCode }): string {
  return ROUTINE_ERROR_MESSAGES[error.code];
}
