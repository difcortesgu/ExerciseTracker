import * as Haptics from 'expo-haptics';

import type { Result } from '@shared/domain/result';

import type { HapticFeedback, HapticPattern } from '../application/ports/haptic-feedback';
import type { CueOutputError } from '../application/workout-errors';

import { nativeCueCall } from './native-cue-call';

/** Pattern → native call (A6): impacts for ticks and step starts, a notification for success. */
const PATTERNS: Readonly<Record<HapticPattern, () => Promise<void>>> = Object.freeze({
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
});

/**
 * **Adapter**: vibration cues over expo-haptics (S3-14); follows the phone's vibration settings
 * (A7). Never throws.
 */
export class ExpoHapticFeedback implements HapticFeedback {
  play(pattern: HapticPattern): Promise<Result<void, CueOutputError>> {
    return nativeCueCall('haptics', PATTERNS[pattern]);
  }
}
