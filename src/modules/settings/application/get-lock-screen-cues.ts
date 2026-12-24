import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { LockScreenCuesState } from '../domain/lock-screen-cues';

import type { SettingsStorageError } from './unit-preferences-store';

/**
 * Use case (S4-13b, public API): the effective Lock-screen cues state, from the store and
 * `NotificationPermission.status()` (never prompts). Read by the Settings section and, through
 * `@modules/settings`, by `workout` at start and on each return to the foreground (ADR-007 §5;
 * an `err` there reads as off). Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createGetLockScreenCues(deps: { store: LockScreenCuesStore; permission:
 * NotificationPermission; logger: Logger }): GetLockScreenCues` in this file.
 */
export type GetLockScreenCues = () => Promise<Result<LockScreenCuesState, SettingsStorageError>>;

export const GetLockScreenCuesToken = createToken<GetLockScreenCues>('settings.GetLockScreenCues');
