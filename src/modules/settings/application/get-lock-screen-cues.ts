import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { NotificationPermission } from '@shared/application/notification-permission';
import { map, type Result } from '@shared/domain/result';

import { effectiveLockScreenCues, type LockScreenCuesState } from '../domain/lock-screen-cues';

import type { LockScreenCuesStore } from './lock-screen-cues-store';
import { logged } from './settings-use-case-support';

import type { SettingsStorageError } from './unit-preferences-store';

/**
 * Use case (S4-13b, public API): the effective Lock-screen cues state, from the store and
 * `NotificationPermission.status()` (never prompts). Read by the Settings section and, through
 * `@modules/settings`, by `workout` at start and on each return to the foreground (ADR-007 §5;
 * an `err` there reads as off). Never rejects; failures are logged.
 */
export type GetLockScreenCues = () => Promise<Result<LockScreenCuesState, SettingsStorageError>>;

export const GetLockScreenCuesToken = createToken<GetLockScreenCues>('settings.GetLockScreenCues');

export interface LockScreenCuesDependencies {
  readonly store: LockScreenCuesStore;
  readonly permission: NotificationPermission;
  readonly logger: Logger;
}

export function createGetLockScreenCues(deps: LockScreenCuesDependencies): GetLockScreenCues {
  return async () => {
    const stored = await deps.store.load();
    const permission = await deps.permission.status();
    return logged(
      deps.logger,
      'The lock-screen cues setting could not be read.',
      map(stored, (choice) => effectiveLockScreenCues(choice, permission)),
    );
  };
}
