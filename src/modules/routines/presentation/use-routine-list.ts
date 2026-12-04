import { useCallback, useState } from 'react';

import { useDependency } from '@core/presentation';
import type { RoutineId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';
import { useRefreshOnReturn, useResultLoader, type LoadState } from '@shared/ui';

import { DeleteRoutineToken } from '../application/delete-routine';
import { DuplicateRoutineToken } from '../application/duplicate-routine';
import { ListRoutinesToken } from '../application/list-routines';
import type { RoutineListItem } from '../application/routine-dtos';
import type { ListRoutinesError, RoutineLookupError } from '../application/routine-errors';

/** Which row action failed last (shown until the next action). */
export type RoutineActionFailure = 'duplicate' | 'delete';

export interface RoutineList {
  readonly list: LoadState<readonly RoutineListItem[], ListRoutinesError>;
  readonly reload: () => void;
  readonly duplicate: (id: RoutineId) => Promise<void>;
  readonly remove: (id: RoutineId) => Promise<void>;
  readonly actionFailure: RoutineActionFailure | null;
}

/**
 * View model (MVVM) of the Routines tab (S2-16): the list from `ListRoutines` (newest first, status
 * and estimate already computed by the use case), refreshed when the tab is shown again, and the
 * Duplicate / Delete row actions; every action refreshes the list.
 */
export function useRoutineList(): RoutineList {
  const listRoutines = useDependency(ListRoutinesToken);
  const duplicateRoutine = useDependency(DuplicateRoutineToken);
  const deleteRoutine = useDependency(DeleteRoutineToken);
  const { state, reload } = useResultLoader(listRoutines);
  const [actionFailure, setActionFailure] = useState<RoutineActionFailure | null>(null);
  useRefreshOnReturn(reload);

  const run = useCallback(
    async (
      action: RoutineActionFailure,
      call: () => Promise<Result<unknown, RoutineLookupError>>,
    ) => {
      setActionFailure(null);
      const outcome = await call();
      setActionFailure(outcome.ok ? null : action);
      reload();
    },
    [reload],
  );

  return {
    list: state,
    reload,
    duplicate: (id) => run('duplicate', () => duplicateRoutine(id)),
    remove: (id) => run('delete', () => deleteRoutine(id)),
    actionFailure,
  };
}
