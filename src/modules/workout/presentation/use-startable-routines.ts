import { useCallback } from 'react';

import { useDependency } from '@core/presentation';
import { ListRoutinesToken, type ListRoutinesError, type RoutineListItem } from '@modules/routines';
import { useRefreshOnReturn, useResultLoader, type LoadState } from '@shared/ui';

/** A listed routine whose readiness is known to be `ready`, so its estimate is always there. */
export type ReadyRoutineListItem = RoutineListItem & {
  readonly readiness: Extract<RoutineListItem['readiness'], { readonly status: 'ready' }>;
};

export interface StartableRoutines {
  /** Ready routines in the use case's order (readiness is `ListRoutines`'s rule, not ours). */
  readonly ready: readonly ReadyRoutineListItem[];
  /** Drafts cannot be started; the tab points to the Routines tab for them. */
  readonly draftCount: number;
}

export interface StartableRoutinesView {
  readonly state: LoadState<StartableRoutines, ListRoutinesError>;
  readonly reload: () => void;
}

const isReady = (item: RoutineListItem): item is ReadyRoutineListItem =>
  item.readiness.status === 'ready';

/**
 * View model (MVVM) of the Workout tab (S3-16): the routines the user can start, from the routines
 * public `ListRoutines`, again whenever the tab is shown after another screen covered it.
 */
export function useStartableRoutines(): StartableRoutinesView {
  const listRoutines = useDependency(ListRoutinesToken);
  const load = useCallback(async () => {
    const listed = await listRoutines();
    if (!listed.ok) return listed;
    const ready = listed.value.filter(isReady);
    return { ok: true as const, value: { ready, draftCount: listed.value.length - ready.length } };
  }, [listRoutines]);
  const { state, reload } = useResultLoader(load);
  useRefreshOnReturn(reload);
  return { state, reload };
}
