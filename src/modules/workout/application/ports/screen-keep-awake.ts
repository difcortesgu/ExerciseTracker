import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { CueOutputError } from '../workout-errors';

/**
 * Port: keeps the screen on during a workout, also while paused (S3-12, S3-14, A3). Adapter:
 * expo-keep-awake with one named tag (`infrastructure/expo-screen-keep-awake.ts`); fake:
 * `FakeScreenKeepAwake` (exposes `isActive`). Contract suite:
 * `test/contracts/workout/screen-keep-awake.contract.ts`. Never throws.
 */
export interface ScreenKeepAwake {
  activate(): Promise<Result<void, CueOutputError>>;
  /** Harmless when not active or released twice. */
  release(): Promise<Result<void, CueOutputError>>;
}

export const ScreenKeepAwakeToken = createToken<ScreenKeepAwake>('workout.ScreenKeepAwake');
