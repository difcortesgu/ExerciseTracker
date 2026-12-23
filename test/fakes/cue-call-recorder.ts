import type { CueOutputError } from '@modules/workout/application/workout-errors';
import { err, ok, type Result } from '@shared/domain/result';

import { cueOutputFailure, type CueOutput } from './cue-output-failure';

/**
 * Shared plumbing of the recording cue fakes (rule of three: audio, speech, haptics, keep-awake):
 * records each port call by method name and answers `ok`, or the arranged failure of that method.
 * `hold(method)` makes the next call of `method` land late, like a slow native call (M1).
 */
export class CueCallRecorder<Method extends string> {
  private recorded: readonly Method[] = Object.freeze([]);
  private readonly failing = new Set<Method>();
  private readonly held = new Map<Method, Promise<void>>();

  constructor(private readonly output: CueOutput) {}

  get calls(): readonly Method[] {
    return this.recorded;
  }

  failOn(method: Method): void {
    this.failing.add(method);
  }

  /**
   * Holds the next call of `method`: it is recorded and answered only once the returned resume
   * function is called (at once if it was resumed before it came).
   */
  hold(method: Method): () => void {
    let resume: () => void = () => undefined;
    this.held.set(
      method,
      new Promise<void>((resolve) => {
        resume = resolve;
      }),
    );
    return resume;
  }

  /** Records `method` and resolves with `value`, or the arranged failure (after a hold). */
  async answer<T>(method: Method, value: T): Promise<Result<T, CueOutputError>> {
    const gate = this.held.get(method);
    if (gate !== undefined) {
      this.held.delete(method);
      await gate;
    }
    this.recorded = Object.freeze([...this.recorded, method]);
    return this.failing.has(method) ? err(cueOutputFailure(this.output)) : ok(value);
  }
}
