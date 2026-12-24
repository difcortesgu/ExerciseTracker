import type {
  LastSessionLookup,
  LastSessionQuery,
} from '@modules/workout/application/ports/last-session-lookup';
import {
  EMPTY_LAST_SESSION,
  type LastSessionLogs,
} from '@modules/workout/domain/last-session-logs';
import type { DomainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * Stub of workout's `LastSessionLookup` port (S4-10): answers the arranged logs (none by default)
 * or the arranged error, and records every query.
 */
export class StubLastSessionLookup {
  private answer: Result<LastSessionLogs, DomainError> = ok(EMPTY_LAST_SESSION);
  private recorded: readonly LastSessionQuery[] = Object.freeze([]);

  readonly lookup: LastSessionLookup = (query) => {
    this.recorded = Object.freeze([...this.recorded, query]);
    return Promise.resolve(this.answer);
  };

  get queries(): readonly LastSessionQuery[] {
    return this.recorded;
  }

  answering(logs: LastSessionLogs): this {
    this.answer = ok(logs);
    return this;
  }

  failingWith(error: DomainError): this {
    this.answer = err(error);
    return this;
  }
}
