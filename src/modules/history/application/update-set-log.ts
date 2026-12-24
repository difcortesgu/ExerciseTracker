import type { ExerciseLibraryError, GetExerciseReferences } from '@modules/exercises';
import {
  validateSetLogValues,
  type CompletedSetLog,
  type InvalidSetLogError,
  type SetLogValues,
} from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { SessionId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

import { sessionNotFound } from './history-errors';
import { announce, logged } from './history-use-case-support';
import type { SessionChanges } from './session-changes';
import { sessionExercisesOf } from './session-exercises';
import type {
  HistoryStorageError,
  SessionNotFoundError,
  SessionRepository,
} from './session-repository';

/** A skipped log has no values to correct (Q3: no new sets, times read-only). */
export type SetLogNotEditableError = DomainError<'history.setLogNotEditable'>;

export interface UpdateSetLogInput {
  readonly sessionId: SessionId;
  readonly stepIndex: number;
  readonly values: SetLogValues;
}

/**
 * Use case (S4-14, S4-17, S4-20): replaces the values of one completed log after the S3-10
 * validation (`validateSetLogValues` with the exercise's `loggedFieldsOf`, from `@modules/workout`;
 * no second rule); times stay. Publishes `SessionChanged` (`setLogUpdated`).
 */
export type UpdateSetLog = (
  input: UpdateSetLogInput,
) => Promise<
  Result<
    void,
    | InvalidSetLogError
    | SetLogNotEditableError
    | HistoryStorageError
    | SessionNotFoundError
    | ExerciseLibraryError
  >
>;

export const UpdateSetLogToken = createToken<UpdateSetLog>('history.UpdateSetLog');

export const setLogNotEditable = (stepIndex: number): SetLogNotEditableError =>
  domainError('history.setLogNotEditable', 'A skipped set has no values to correct.', {
    stepIndex,
  });

export interface UpdateSetLogDependencies {
  readonly repository: SessionRepository;
  readonly getExerciseReferences: GetExerciseReferences;
  readonly changes: SessionChanges;
  readonly logger: Logger;
}

type UpdateSetLogResult = Awaited<ReturnType<UpdateSetLog>>;

/** The completed log at the step, or why it cannot be edited. */
async function editableLog(
  repository: SessionRepository,
  { sessionId, stepIndex }: UpdateSetLogInput,
): Promise<
  Result<CompletedSetLog, HistoryStorageError | SessionNotFoundError | SetLogNotEditableError>
> {
  const found = await repository.get(sessionId);
  if (!found.ok) return found;
  const log = found.value?.setLogs.find((each) => each.origin.stepIndex === stepIndex);
  if (found.value === null) return err(sessionNotFound(sessionId));
  if (log === undefined) return err(sessionNotFound(sessionId, stepIndex));
  return log.status === 'completed' ? ok(log) : err(setLogNotEditable(stepIndex));
}

export function createUpdateSetLog(deps: UpdateSetLogDependencies): UpdateSetLog {
  const update = async (input: UpdateSetLogInput): Promise<UpdateSetLogResult> => {
    const log = await editableLog(deps.repository, input);
    if (!log.ok) return log;
    const exercises = await sessionExercisesOf(deps.getExerciseReferences, [log.value]);
    if (!exercises.ok) return exercises;
    const values = validateSetLogValues(input.values, exercises.value(log.value.exerciseId).fields);
    if (!values.ok) return values;
    const replaced = await deps.repository.replaceSetLog(
      input.sessionId,
      Object.freeze({ ...log.value, values: values.value }),
    );
    if (replaced.ok) announce(deps.changes, input.sessionId, 'setLogUpdated');
    return replaced;
  };
  return async (input) =>
    logged(deps.logger, 'The set could not be corrected.', await update(input));
}
