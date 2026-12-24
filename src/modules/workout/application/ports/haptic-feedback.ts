import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { CueOutputError } from '../workout-errors';

/** light: 3-2-1 tick; medium: step start; success: workout complete (A6). */
export type HapticPattern = 'light' | 'medium' | 'success';

/**
 * Port: vibration cues (S3-12, S3-14). Adapter: expo-haptics
 * (`infrastructure/expo-haptic-feedback.ts`); fake: `RecordingHapticFeedback`. Contract suite:
 * `test/contracts/workout/haptic-feedback.contract.ts`. Never throws.
 */
export interface HapticFeedback {
  play(pattern: HapticPattern): Promise<Result<void, CueOutputError>>;
}

export const HapticFeedbackToken = createToken<HapticFeedback>('workout.HapticFeedback');
