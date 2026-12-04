import { describeCause } from '@shared/domain/describe-cause';
import { domainError } from '@shared/domain/domain-error';

import type { RoutineStorageError } from './routine-repository';

/** The `routines.storageFailed` error every routine repository implementation returns (S2-10). */
export function routineStorageFailed(cause: unknown): RoutineStorageError {
  return domainError('routines.storageFailed', 'Your routines could not be read or saved.', {
    cause: describeCause(cause),
  });
}
