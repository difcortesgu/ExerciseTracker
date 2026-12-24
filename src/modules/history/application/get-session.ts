import type { ExerciseLibraryError } from '@modules/exercises';
import { createToken } from '@shared/application/di/token';
import type { SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { SessionDetail } from './history-dtos';
import type { HistoryStorageError, SessionNotFoundError } from './session-repository';

/** Use case (S4-14, S4-17): one session with names and editable fields (`GetExerciseReferences`). */
export type GetSession = (
  id: SessionId,
) => Promise<
  Result<SessionDetail, HistoryStorageError | SessionNotFoundError | ExerciseLibraryError>
>;

export const GetSessionToken = createToken<GetSession>('history.GetSession');
