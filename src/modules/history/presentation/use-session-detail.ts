import { useCallback, useState } from 'react';

import { useDependency } from '@core/presentation';
import type { SetLogSaveOutcome, SetLogValues } from '@modules/workout';
import type { SessionId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';
import { useResultLoader, type LoadState } from '@shared/ui';

import { DeleteSessionToken } from '../application/delete-session';
import { DeleteSetLogToken } from '../application/delete-set-log';
import { GetSessionToken, type GetSession } from '../application/get-session';
import type { SessionDetail } from '../application/history-dtos';
import { UpdateSetLogToken } from '../application/update-set-log';

type GetSessionError = Extract<Awaited<ReturnType<GetSession>>, { ok: false }>['error'];

export interface SessionDetailView {
  readonly state: LoadState<SessionDetail, GetSessionError>;
  readonly reload: () => void;
  /** An edit or delete failed and nothing was changed. */
  readonly actionFailed: boolean;
  /** `UpdateSetLog` for one log (values already in canonical units); reloads when stored. */
  readonly updateLog: (stepIndex: number, values: SetLogValues) => Promise<SetLogSaveOutcome>;
  /** `DeleteSetLog`; reloads when removed. Answers whether it worked. */
  readonly deleteLog: (stepIndex: number) => Promise<boolean>;
  /** `DeleteSession`. Answers whether it worked (the screen then leaves). */
  readonly deleteSession: () => Promise<boolean>;
}

/**
 * View model (MVVM) of the session detail (S4-17): reads the session through `GetSession` and
 * changes it only through `UpdateSetLog`, `DeleteSetLog` and `DeleteSession` (validation is
 * `UpdateSetLog`'s, none lives here).
 */
export function useSessionDetail(sessionId: SessionId): SessionDetailView {
  const getSession = useDependency(GetSessionToken);
  const updateSetLog = useDependency(UpdateSetLogToken);
  const deleteSetLog = useDependency(DeleteSetLogToken);
  const deleteSession = useDependency(DeleteSessionToken);
  const { state, reload } = useResultLoader(
    useCallback(() => getSession(sessionId), [getSession, sessionId]),
  );
  const [actionFailed, setActionFailed] = useState(false);

  const settle = useCallback(
    (outcome: Result<unknown, unknown>, reloadAfter: boolean): boolean => {
      setActionFailed(!outcome.ok);
      if (outcome.ok && reloadAfter) reload();
      return outcome.ok;
    },
    [reload],
  );

  const updateLog = useCallback(
    async (stepIndex: number, values: SetLogValues): Promise<SetLogSaveOutcome> => {
      const outcome = await updateSetLog({ sessionId, stepIndex, values });
      // Invalid values are the form's to show next to their fields, not a general failure.
      const isInvalid = !outcome.ok && outcome.error.code === 'workout.invalidSetLog';
      setActionFailed(!outcome.ok && !isInvalid);
      if (outcome.ok) reload();
      return outcome;
    },
    [updateSetLog, sessionId, reload],
  );

  return {
    state,
    reload,
    actionFailed,
    updateLog,
    deleteLog: async (stepIndex) => settle(await deleteSetLog(sessionId, stepIndex), true),
    deleteSession: async () => settle(await deleteSession(sessionId), false),
  };
}
