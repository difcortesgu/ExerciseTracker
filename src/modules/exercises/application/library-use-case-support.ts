import { createOutcomeLogger } from '@shared/application/outcome-logging';
import { domainError } from '@shared/domain/domain-error';
import type { IdGenerator } from '@shared/application/id-generator';
import { parseExerciseId, type ExerciseId } from '@shared/domain/ids';
import { err, map, ok, type Result } from '@shared/domain/result';

import type { Exercise } from '../domain/exercise';
import type { ExerciseNotFoundError } from '../domain/exercise-errors';
import { mergeVocabulary, type Vocabulary } from '../domain/vocabulary';

import type { ExerciseReader, ExerciseStorageError, VocabularyReader } from './exercise-repository';

/**
 * Helpers shared by the exercises use cases (DRY: every library use case logs its failures the
 * same way and reads the merged vocabulary the same way).
 */

/**
 * Logs a failed result with its code (`warn`, or `info` for `exercises.notFound`, a stale link and
 * not a fault; validation issues and denied permissions are the user's own input and are not
 * logged) and returns the result unchanged, so a use case can end with
 * `return logged(logger, message, outcome)`.
 */
export const logged = createOutcomeLogger({
  infoCodes: ['exercises.notFound'],
  unloggedCodes: ['exercises.invalidExercise', 'exercises.photoPermissionDenied'],
});

/** Every stored vocabulary value, merged for display by the domain (`mergeVocabulary`). */
export async function loadVocabulary(
  reader: VocabularyReader,
): Promise<Result<Vocabulary, ExerciseStorageError>> {
  return map(await reader.listValues(), mergeVocabulary);
}

/** Unknown id, or archived where only active exercises count (S1-15, S1-17, S1-21). */
export function exerciseNotFound(id: ExerciseId): ExerciseNotFoundError {
  return domainError('exercises.notFound', 'The exercise does not exist.', { id });
}

/** The active exercise with this id, or `exercises.notFound` (unknown or archived). */
export async function findActiveExercise(
  reader: ExerciseReader,
  id: ExerciseId,
): Promise<Result<Exercise, ExerciseStorageError | ExerciseNotFoundError>> {
  const found = await reader.findById(id);
  if (!found.ok) return found;
  return found.value === null ? err(exerciseNotFound(id)) : ok(found.value);
}

/** A new exercise id; a blank id from the generator breaks its contract (programmer error). */
export function nextExerciseId(idGenerator: IdGenerator): ExerciseId {
  const id = parseExerciseId(idGenerator.next());
  if (!id.ok) throw new Error('The IdGenerator returned a blank exercise id.');
  return id.value;
}
