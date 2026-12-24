import type { SessionRecorder } from '@modules/workout/application/ports/session-recorder';
import type { SessionRecord } from '@modules/workout/domain/session-record';
import type { DomainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * Fake of workout's `SessionRecorder` port (S4-08): records every record it is asked to save and
 * answers `ok`, or the failures arranged with `failNext` (one per call, in order).
 */
export class RecordingSessionRecorder {
  private records: readonly SessionRecord[] = Object.freeze([]);
  private readonly failures: DomainError[] = [];

  readonly record: SessionRecorder = (record) => {
    this.records = Object.freeze([...this.records, record]);
    const failure = this.failures.shift();
    const outcome: Result<void, DomainError> = failure === undefined ? ok(undefined) : err(failure);
    return Promise.resolve(outcome);
  };

  get saved(): readonly SessionRecord[] {
    return this.records;
  }

  failNext(...failures: readonly DomainError[]): this {
    this.failures.push(...failures);
    return this;
  }
}
