import { describeCause } from '@shared/domain/describe-cause';
import { domainError } from '@shared/domain/domain-error';

import type { SettingsStorageError } from './unit-preferences-store';

/** The `settings.storageFailed` error every settings store implementation returns (S2-14). */
export function settingsStorageFailed(cause: unknown): SettingsStorageError {
  return domainError('settings.storageFailed', 'Your settings could not be read or saved.', {
    cause: describeCause(cause),
  });
}
