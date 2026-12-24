import type { ScreenKeepAwake } from '@modules/workout/application/ports/screen-keep-awake';
import type { CueOutputError } from '@modules/workout/application/workout-errors';
import type { Result } from '@shared/domain/result';

import { CueCallRecorder } from './cue-call-recorder';

type KeepAwakeMethod = keyof ScreenKeepAwake;

/**
 * Fake `ScreenKeepAwake`: `isActive` tells whether the screen is kept on (A3); `hold(method)`
 * makes the next call land (and change the state) only when resumed.
 */
export class FakeScreenKeepAwake implements ScreenKeepAwake {
  private readonly recorder = new CueCallRecorder<KeepAwakeMethod>('keepAwake');
  private active = false;

  get isActive(): boolean {
    return this.active;
  }

  get calls(): readonly KeepAwakeMethod[] {
    return this.recorder.calls;
  }

  failOn(method: KeepAwakeMethod): this {
    this.recorder.failOn(method);
    return this;
  }

  hold(method: KeepAwakeMethod): () => void {
    return this.recorder.hold(method);
  }

  activate(): Promise<Result<void, CueOutputError>> {
    return this.change('activate', true);
  }

  release(): Promise<Result<void, CueOutputError>> {
    return this.change('release', false);
  }

  private async change(
    method: KeepAwakeMethod,
    active: boolean,
  ): Promise<Result<void, CueOutputError>> {
    const answered = await this.recorder.answer(method, undefined);
    if (answered.ok) this.active = active;
    return answered;
  }
}
