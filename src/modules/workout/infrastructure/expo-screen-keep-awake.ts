import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { ok, type Result } from '@shared/domain/result';

import type { ScreenKeepAwake } from '../application/ports/screen-keep-awake';
import type { CueOutputError } from '../application/workout-errors';

import { nativeCueCall } from './native-cue-call';

/** One named tag, so the player's keep-awake never releases someone else's (S3-14). */
export const WORKOUT_KEEP_AWAKE_TAG = 'workout-player';

/**
 * **Adapter**: keeps the screen on over expo-keep-awake (S3-14, A3). Deactivates only what it
 * activated, so releasing twice (summary, then leaving the player) is harmless. Never throws.
 */
export class ExpoScreenKeepAwake implements ScreenKeepAwake {
  private active = false;

  async activate(): Promise<Result<void, CueOutputError>> {
    const activated = await nativeCueCall('keepAwake', () =>
      activateKeepAwakeAsync(WORKOUT_KEEP_AWAKE_TAG),
    );
    if (activated.ok) this.active = true;
    return activated;
  }

  async release(): Promise<Result<void, CueOutputError>> {
    if (!this.active) return ok(undefined);
    this.active = false;
    return nativeCueCall('keepAwake', () => deactivateKeepAwake(WORKOUT_KEEP_AWAKE_TAG));
  }
}
