import { createOutcomeLogger } from '@shared/application/outcome-logging';
import { domainError } from '@shared/domain/domain-error';
import type { RoutineId } from '@shared/domain/ids';

import type { RoutineNotFoundError } from './routine-errors';

/**
 * Helpers shared by the routines use cases (DRY: every use case logs its failures the same way).
 * Every `err` is logged with its code at `warn`, except `routines.notFound` (a stale link, not a
 * fault) at `info` (sprint-2 "Behaviour the implementations must honour").
 */

/** Logs a failed result and returns it unchanged: `return logged(logger, message, outcome)`. */
export const logged = createOutcomeLogger({ infoCodes: ['routines.notFound'] });

/** `routines.notFound` for a stale link, an unknown or a deleted routine. */
export function routineNotFound(id: RoutineId): RoutineNotFoundError {
  return domainError('routines.notFound', 'The routine does not exist.', { id });
}
