import type { SessionRecorder } from '@modules/workout/application/ports/session-recorder';
import type { SessionRecord } from '@modules/workout/domain/session-record';
import type { DomainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * Fake of workout's `SessionRecorder` port (S4-08): records every record it is asked to save and
 * answers `ok`, or the failures arranged with `failNext` (one per call, in order). `stored` is what
 * the idempotent port keeps: each successfully saved `record.id` once.
 */
export class RecordingSessionRecorder {
  private records: readonly SessionRecord[] = Object.freeze([]);
  private readonly failures: DomainError[] = [];
  private kept: readonly SessionRecord[] = Object.freeze([]);

  readonly record: SessionRecorder = (record) => {
    this.records = Object.freeze([...this.records, record]);
    const failure = this.failures.shift();
    if (failure === undefined && !this.kept.some(({ id }) => id === record.id)) {
      this.kept = Object.freeze([...this.kept, record]);
    }
    const outcome: Result<void, DomainError> = failure === undefined ? ok(undefined) : err(failure);
    return Promise.resolve(outcome);
  };

  get saved(): readonly SessionRecord[] {
    return this.records;
  }

  get stored(): readonly SessionRecord[] {
    return this.kept;
  }

  failNext(...failures: readonly DomainError[]): this {
    this.failures.push(...failures);
    return this;
  }
}
