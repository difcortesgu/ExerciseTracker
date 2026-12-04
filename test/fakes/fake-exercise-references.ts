import type { ExerciseReference } from '@modules/exercises/application/exercise-dtos';
import type { GetExerciseReferences } from '@modules/exercises/application/get-exercise-references';
import type { ExerciseLibraryError } from '@modules/exercises/application/library-errors';
import type { ExerciseId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * Stub of the exercises `GetExerciseReferences` use case (S2-12) for the routines use cases and
 * view models: answers the arranged references for the requested ids (unknown ids absent, archived
 * included, like the real one), or the arranged error, and records the ids of every call.
 */
export class FakeExerciseReferences {
  private readonly references = new Map<ExerciseId, ExerciseReference>();
  private failure: ExerciseLibraryError | null = null;
  private recordedCalls: readonly (readonly ExerciseId[])[] = Object.freeze([]);

  constructor(references: readonly ExerciseReference[] = []) {
    references.forEach((reference) => this.add(reference));
  }

  readonly getExerciseReferences: GetExerciseReferences = (ids) => {
    this.recordedCalls = Object.freeze([...this.recordedCalls, Object.freeze([...ids])]);
    return Promise.resolve(this.answer(ids));
  };

  /** The ids requested by each call, in call order. */
  get calls(): readonly (readonly ExerciseId[])[] {
    return this.recordedCalls;
  }

  add(reference: ExerciseReference): this {
    this.references.set(reference.id, reference);
    return this;
  }

  failWith(error: ExerciseLibraryError): this {
    this.failure = error;
    return this;
  }

  private answer(
    ids: readonly ExerciseId[],
  ): Result<ReadonlyMap<ExerciseId, ExerciseReference>, ExerciseLibraryError> {
    if (this.failure !== null) return err(this.failure);
    const found = new Map<ExerciseId, ExerciseReference>();
    ids.forEach((id) => {
      const reference = this.references.get(id);
      if (reference !== undefined) found.set(id, reference);
    });
    return ok(found);
  }
}
