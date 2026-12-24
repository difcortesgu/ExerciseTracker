import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { LockScreenCuesState } from '../domain/lock-screen-cues';

import type { SettingsStorageError } from './unit-preferences-store';

/**
 * Use case (S4-13b, Q4): turning on requests the permission (the only place in the app that may
 * prompt; the screen shows its one-line explanation first) and stores on only when `granted`;
 * `denied` / `blocked` store off and return the state so the screen shows the Android-settings
 * hint. Turning off stores off (the permission is left as is). Returns the new effective state.
 * Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createSetLockScreenCues(deps: { store; permission; logger })` in this file.
 */
export type SetLockScreenCues = (
  on: boolean,
) => Promise<Result<LockScreenCuesState, SettingsStorageError>>;

export const SetLockScreenCuesToken = createToken<SetLockScreenCues>('settings.SetLockScreenCues');
