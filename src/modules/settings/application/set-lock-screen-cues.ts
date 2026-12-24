import { createToken } from '@shared/application/di/token';
import { map, type Result } from '@shared/domain/result';

import { effectiveLockScreenCues, type LockScreenCuesState } from '../domain/lock-screen-cues';

import type { LockScreenCuesDependencies } from './get-lock-screen-cues';
import { logged } from './settings-use-case-support';

import type { SettingsStorageError } from './unit-preferences-store';

/**
 * Use case (S4-13b, Q4): turning on requests the permission (the only place in the app that may
 * prompt; the screen shows its one-line explanation first) and stores on only when `granted`;
 * `denied` / `blocked` store off and return the state so the screen shows the Android-settings
 * hint. Turning off stores off (the permission is left as is). Returns the new effective state.
 * Never rejects; failures are logged.
 */
export type SetLockScreenCues = (
  on: boolean,
) => Promise<Result<LockScreenCuesState, SettingsStorageError>>;

export const SetLockScreenCuesToken = createToken<SetLockScreenCues>('settings.SetLockScreenCues');

/** Turning on prompts (only here, Q4); the stored choice is on only when granted. */
export function createSetLockScreenCues(deps: LockScreenCuesDependencies): SetLockScreenCues {
  return async (on) => {
    const permission = on ? await deps.permission.request() : await deps.permission.status();
    const choice = on && permission === 'granted';
    return logged(
      deps.logger,
      'The lock-screen cues setting could not be saved.',
      map(await deps.store.save(choice), () => effectiveLockScreenCues(choice, permission)),
    );
  };
}
