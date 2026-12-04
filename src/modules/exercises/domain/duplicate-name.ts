import { firstFreeName } from '@shared/domain/free-name';

import { comparisonKey, normaliseDisplayText, type ComparisonKey } from './comparison-key';
import { EXERCISE_LIMITS } from './exercise-draft';

const FIRST_NUMBER_SHOWN = 2;

/** " (custom)" for the first suggestion, then " (custom 2)", " (custom 3)" … */
function suffixFor(attempt: number): string {
  return attempt < FIRST_NUMBER_SHOWN ? ' (custom)' : ` (custom ${attempt})`;
}

/**
 * The prefilled name of "Duplicate as custom" (S1-23, decision Q6): "<name> (custom)", or the first
 * free "(custom n)" from 2 upwards, compared by comparison key with the active exercises' names and
 * always within the 80-character limit (the base name is shortened if needed). Pure; the name is
 * checked again on save, since it may become taken in between. The loop is the shared
 * `firstFreeName` (T6); exercises keep their own suffix and "taken" rule.
 */
export function suggestDuplicateName(name: string, takenKeys: ReadonlySet<ComparisonKey>): string {
  return firstFreeName(normaliseDisplayText(name), {
    maxLength: EXERCISE_LIMITS.nameMaxLength,
    suffixFor,
    isTaken: (candidate) => takenKeys.has(comparisonKey(candidate)),
  });
}
