import type { CueOutputError } from '@modules/workout/application/workout-errors';
import { err, ok, type Result } from '@shared/domain/result';

import { cueOutputFailure, type CueOutput } from './cue-output-failure';

/**
 * Shared plumbing of the recording cue fakes (rule of three: audio, speech, haptics, keep-awake):
 * records each port call by method name and answers `ok`, or the arranged failure of that method.
 */
export class CueCallRecorder<Method extends string> {
  private recorded: readonly Method[] = Object.freeze([]);
  private readonly failing = new Set<Method>();

  constructor(private readonly output: CueOutput) {}

  get calls(): readonly Method[] {
    return this.recorded;
  }

  failOn(method: Method): void {
    this.failing.add(method);
  }

  isFailing(method: Method): boolean {
    return this.failing.has(method);
  }

  /** Records `method` and resolves with `value`, or the arranged failure. */
  answer<T>(method: Method, value: T): Promise<Result<T, CueOutputError>> {
    this.recorded = Object.freeze([...this.recorded, method]);
    return Promise.resolve(
      this.failing.has(method) ? err(cueOutputFailure(this.output)) : ok(value),
    );
  }
}
