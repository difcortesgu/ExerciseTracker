import type { ExerciseLibraryError, GetExerciseReferences } from '@modules/exercises';
import type { SetLog } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { ExerciseId, SessionId } from '@shared/domain/ids';
import { err, map, type Result } from '@shared/domain/result';

import type { SessionDetail, SessionExerciseGroup } from './history-dtos';
import { sessionNotFound } from './history-errors';
import { logged } from './history-use-case-support';
import { sessionExercisesOf, type SessionExercise } from './session-exercises';
import type {
  HistoryStorageError,
  SessionNotFoundError,
  SessionRepository,
} from './session-repository';

/** Use case (S4-14, S4-17): one session with names and editable fields (`GetExerciseReferences`). */
export type GetSession = (
  id: SessionId,
) => Promise<
  Result<SessionDetail, HistoryStorageError | SessionNotFoundError | ExerciseLibraryError>
>;

export const GetSessionToken = createToken<GetSession>('history.GetSession');

export { UNKNOWN_EXERCISE_NAME } from './session-exercises';

export interface GetSessionDependencies {
  readonly repository: SessionRepository;
  readonly getExerciseReferences: GetExerciseReferences;
  readonly logger: Logger;
}

/** Consecutive logs of one exercise form a group (a superset alternates groups). */
function groupsOf(
  logs: readonly SetLog[],
  exerciseOf: (id: ExerciseId) => SessionExercise,
): readonly SessionExerciseGroup[] {
  const runs = logs.reduce<{ readonly exerciseId: ExerciseId; readonly logs: SetLog[] }[]>(
    (found, log) => {
      const last = found.at(-1);
      if (last?.exerciseId === log.exerciseId) last.logs.push(log);
      else found.push({ exerciseId: log.exerciseId, logs: [log] });
      return found;
    },
    [],
  );
  return Object.freeze(
    runs.map(({ exerciseId, logs: runLogs }) => {
      const exercise = exerciseOf(exerciseId);
      return Object.freeze({
        exerciseId,
        exerciseName: exercise.name,
        isArchived: exercise.isArchived,
        fields: exercise.fields,
        logs: Object.freeze(runLogs),
      });
    }),
  );
}

export function createGetSession(deps: GetSessionDependencies): GetSession {
  const detail = async (id: SessionId): ReturnType<GetSession> => {
    const found = await deps.repository.get(id);
    if (!found.ok) return found;
    if (found.value === null) return err(sessionNotFound(id));
    const session = found.value;
    const exercises = await sessionExercisesOf(deps.getExerciseReferences, session.setLogs);
    return map(exercises, (exerciseOf) =>
      Object.freeze({ session, groups: groupsOf(session.setLogs, exerciseOf) }),
    );
  };
  return async (id) => logged(deps.logger, 'The workout could not be opened.', await detail(id));
}
