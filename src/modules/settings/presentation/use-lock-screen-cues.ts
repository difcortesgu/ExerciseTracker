import { useCallback, useState } from 'react';

import { useDependency } from '@core/presentation';
import { useRefreshOnReturn, useResultLoader, type LoadState } from '@shared/ui';

import { GetLockScreenCuesToken } from '../application/get-lock-screen-cues';
import { SetLockScreenCuesToken } from '../application/set-lock-screen-cues';
import type { SettingsStorageError } from '../application/unit-preferences-store';
import type { LockScreenCuesState } from '../domain/lock-screen-cues';

export interface LockScreenCuesView {
  readonly state: LoadState<LockScreenCuesState, SettingsStorageError>;
  readonly reload: () => void;
  /** Show "enable it in Android settings": the user wants cues (stored on, or just asked) but Android does not allow notifications. */
  readonly showAndroidSettingsHint: boolean;
  /** The choice could not be stored. */
  readonly saveFailed: boolean;
  /** `SetLockScreenCues`: turning on is where the system dialog comes from (Q4). */
  readonly setOn: (on: boolean) => void;
}

/**
 * View model (MVVM) of Settings → Lock-screen cues (S4-13b): the effective state through
 * `GetLockScreenCues` (again whenever the screen is shown again, so a permission revoked in
 * Android settings shows up), changes through `SetLockScreenCues`. The decision to ask for the
 * permission is the use case's; this only shows its answer.
 */
export function useLockScreenCues(): LockScreenCuesView {
  const getLockScreenCues = useDependency(GetLockScreenCuesToken);
  const setLockScreenCues = useDependency(SetLockScreenCuesToken);
  const loader = useResultLoader(getLockScreenCues);
  /** The answer of the last change, shown until the state is read again. */
  const [chosen, setChosen] = useState<LockScreenCuesState | null>(null);
  /** The user asked for cues and Android did not allow them. */
  const [refused, setRefused] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const { reload: loaderReload } = loader;
  const reload = useCallback(() => {
    setChosen(null);
    loaderReload();
  }, [loaderReload]);
  useRefreshOnReturn(reload);

  const setOn = useCallback(
    (on: boolean) => {
      void setLockScreenCues(on).then((outcome) => {
        setSaveFailed(!outcome.ok);
        if (!outcome.ok) return;
        setChosen(outcome.value);
        setRefused(on && !outcome.value.on);
      });
    },
    [setLockScreenCues],
  );

  const state: LockScreenCuesView['state'] =
    chosen !== null && loader.state.status === 'loaded'
      ? { status: 'loaded', value: chosen }
      : loader.state;
  const shown = state.status === 'loaded' ? state.value : null;
  const showAndroidSettingsHint =
    shown !== null && !shown.on && shown.permission !== 'granted' && (shown.stored || refused);

  return { state, reload, showAndroidSettingsHint, saveFailed, setOn };
}
