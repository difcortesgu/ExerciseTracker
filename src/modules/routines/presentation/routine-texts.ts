import { toSeconds } from '@shared/domain/duration';
import { countText, formatDurationProse } from '@shared/ui';

import type { DurationEstimate } from '../domain/duration-estimate';

/**
 * UI-only texts of the routines screens (A1). Numbers (totals, counts, issues) always come from the
 * use cases; these functions only put them into words.
 */

const UNTITLED_ROUTINE = 'Untitled routine';
const ABOUT = 'about';
const SECONDS_PER_MINUTE = 60;

const isEstimated = (estimate: DurationEstimate): boolean => estimate.repBasedStepCount > 0;

const approximately = (estimate: DurationEstimate, text: string): string =>
  isEstimated(estimate) ? `${ABOUT} ${text}` : text;

/** A stored name, or "Untitled routine" when it is empty (S2-11). */
export function routineDisplayName(name: string): string {
  return name.length === 0 ? UNTITLED_ROUTINE : name;
}

/** "about 7 min 48 s", or "3 min 50 s" when every step is timed (D1, S2-07). */
export function totalText(estimate: DurationEstimate): string {
  return approximately(estimate, formatDurationProse(toSeconds(estimate.total)));
}

/** "1 min 48 s estimated for 3 rep-based sets"; `null` when nothing is estimated (S2-07). */
export function estimatedPartText(estimate: DurationEstimate): string | null {
  return isEstimated(estimate)
    ? `${formatDurationProse(toSeconds(estimate.estimated))} estimated for ${countText(estimate.repBasedStepCount, 'rep-based set')}`
    : null;
}

/** The list's short total, rounded to whole minutes from one minute: "about 8 min" (S2-16). */
export function listTotalText(estimate: DurationEstimate): string {
  const seconds = toSeconds(estimate.total);
  const shown =
    seconds < SECONDS_PER_MINUTE
      ? seconds
      : Math.round(seconds / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE;
  return approximately(estimate, formatDurationProse(shown));
}

export function problemCountText(count: number): string {
  return countText(count, 'problem');
}

export function exerciseCountText(count: number): string {
  return countText(count, 'exercise');
}
