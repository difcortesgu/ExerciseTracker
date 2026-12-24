import type {
  HapticFeedback,
  HapticPattern,
} from '@modules/workout/application/ports/haptic-feedback';

import { defineContract } from '../contract-harness';

const PATTERNS: readonly HapticPattern[] = ['light', 'medium', 'success'];

/** Contract every `HapticFeedback` honours (S3-12, S3-14): never throws. */
export const describeHapticFeedbackContract = defineContract<HapticFeedback>(
  'HapticFeedback',
  (haptics) => {
    it.each(PATTERNS)('plays the %s pattern', async (pattern) => {
      expect(await haptics().play(pattern)).toEqual({ ok: true, value: undefined });
    });
  },
);
