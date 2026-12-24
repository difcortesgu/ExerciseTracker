import type { ExerciseLibraryError } from '@modules/exercises';
import type { InvalidSetLogError, SetLogValues } from '@modules/workout';
import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { HistoryStorageError, SessionNotFoundError } from './session-repository';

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
