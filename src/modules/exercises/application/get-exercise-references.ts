import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { ExerciseId } from '@shared/domain/ids';
import { ok, type Result } from '@shared/domain/result';

import type { EnsureLibrarySeeded } from './ensure-library-seeded';
import { toExerciseReference } from './exercise-dto-mappers';
import type { ExerciseReference } from './exercise-dtos';
import type { ExerciseReader } from './exercise-repository';
import type { ExerciseLibraryError } from './library-errors';
import { logged } from './library-use-case-support';

/**
 * Use case (public API for other modules, S2-12, ADR-005 §T3): name, tracked metrics, custom and
 * archived flags of the given exercises, **including archived ones** (`findById` with
 * `includeArchived: true`). An id that does not exist at all is simply absent from the map (the
 * caller reports it as unknown). Each distinct id is read once per call, whatever the number of
 * duplicates in `ids`. Awaits `EnsureLibrarySeeded` first (its `err` is returned unchanged). Never
 * rejects; failures are logged.
 *
 * Phase 2 (core-dev, test-first): `createGetExerciseReferences(deps: { ensureLibrarySeeded;
 * reader: ExerciseReader; logger: Logger }): GetExerciseReferences` in this file, and the mapper
 * `toExerciseReference(exercise: Exercise): ExerciseReference` in `exercise-dto-mappers.ts`.
 */
export type GetExerciseReferences = (
  ids: readonly ExerciseId[],
) => Promise<Result<ReadonlyMap<ExerciseId, ExerciseReference>, ExerciseLibraryError>>;

export const GetExerciseReferencesToken = createToken<GetExerciseReferences>(
  'exercises.GetExerciseReferences',
);

export interface GetExerciseReferencesDependencies {
  readonly ensureLibrarySeeded: EnsureLibrarySeeded;
  readonly reader: ExerciseReader;
  readonly logger: Logger;
}

type References = ReadonlyMap<ExerciseId, ExerciseReference>;

async function references(
  deps: GetExerciseReferencesDependencies,
  ids: readonly ExerciseId[],
): Promise<Result<References, ExerciseLibraryError>> {
  const seeded = await deps.ensureLibrarySeeded();
  if (!seeded.ok) return seeded;
  const found = new Map<ExerciseId, ExerciseReference>();
  for (const id of new Set(ids)) {
    const exercise = await deps.reader.findById(id, { includeArchived: true });
    if (!exercise.ok) return exercise;
    if (exercise.value !== null) found.set(id, toExerciseReference(exercise.value));
  }
  return ok(found);
}

export function createGetExerciseReferences(
  deps: GetExerciseReferencesDependencies,
): GetExerciseReferences {
  return async (ids) =>
    logged(
      deps.logger,
      'The exercises of a routine could not be read.',
      await references(deps, ids),
    );
}
