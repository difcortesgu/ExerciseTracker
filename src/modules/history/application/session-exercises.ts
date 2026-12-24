import type {
  ExerciseLibraryError,
  ExerciseReference,
  GetExerciseReferences,
} from '@modules/exercises';
import { loggedFieldsOf, type LoggedField, type SetLog } from '@modules/workout';
import type { ExerciseId } from '@shared/domain/ids';
import { map, type Result } from '@shared/domain/result';

/** Shown for an exercise that is no longer in the library at all (archived ones keep a name). */
export const UNKNOWN_EXERCISE_NAME = 'Unknown exercise';

/** How a session shows one exercise: its current name and the fields its sets may edit. */
export interface SessionExercise {
  readonly name: string;
  readonly isArchived: boolean;
  /** `loggedFieldsOf(trackedMetrics)`, the S3-10 rule; only RPE when the exercise is unknown. */
  readonly fields: readonly LoggedField[];
}

const exerciseOf = (reference: ExerciseReference | undefined): SessionExercise =>
  Object.freeze(
    reference === undefined
      ? { name: UNKNOWN_EXERCISE_NAME, isArchived: true, fields: loggedFieldsOf([]) }
      : {
          name: reference.name,
          isArchived: reference.isArchived,
          fields: loggedFieldsOf(reference.trackedMetrics),
        },
  );

/** Looks up the exercises of `logs` once (`GetExerciseReferences`, archived included). */
export async function sessionExercisesOf(
  getExerciseReferences: GetExerciseReferences,
  logs: readonly SetLog[],
): Promise<Result<(id: ExerciseId) => SessionExercise, ExerciseLibraryError>> {
  const ids = [...new Set(logs.map((log) => log.exerciseId))];
  return map(
    await getExerciseReferences(ids),
    (references) => (id: ExerciseId) => exerciseOf(references.get(id)),
  );
}
