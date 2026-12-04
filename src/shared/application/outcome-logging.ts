import type { DomainError } from '@shared/domain/domain-error';
import type { Result } from '@shared/domain/result';

import type { Logger } from './logger';

/** Which failure codes a module logs differently from the default `warn`. */
export interface OutcomeLogPolicy {
  /** Expected, user-facing outcomes (stale links such as `…notFound`): logged at `info`. */
  readonly infoCodes?: readonly string[];
  /** The user's own input or choice shown in the UI (validation, denied permission): not logged. */
  readonly unloggedCodes?: readonly string[];
}

/**
 * Logs a failed result with its code and returns the result unchanged, so a use case can end with
 * `return logged(logger, message, outcome)`. Successes are never logged.
 */
export type OutcomeLogger = <T, E extends DomainError>(
  logger: Logger,
  message: string,
  outcome: Result<T, E>,
) => Result<T, E>;

/**
 * **Factory** of the one failure-logging rule shared by every module's use cases (Sprint 2 design
 * review: exercises, routines and settings had three copies); each module passes only its policy.
 */
export function createOutcomeLogger(policy: OutcomeLogPolicy = {}): OutcomeLogger {
  const infoCodes: ReadonlySet<string> = new Set(policy.infoCodes);
  const unloggedCodes: ReadonlySet<string> = new Set(policy.unloggedCodes);
  return (logger, message, outcome) => {
    if (!outcome.ok && !unloggedCodes.has(outcome.error.code)) {
      const context = { code: outcome.error.code, details: outcome.error.details };
      if (infoCodes.has(outcome.error.code)) logger.info(message, context);
      else logger.warn(message, context);
    }
    return outcome;
  };
}
