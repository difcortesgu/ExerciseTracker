import { characterCount } from './display-text';

/** How {@link firstFreeName} builds and checks candidates; each module keeps its own rules. */
export interface FreeNameOptions {
  /** Longest allowed result, in characters ({@link characterCount}). */
  readonly maxLength: number;
  /** The suffix of attempt 1, 2, 3, … (e.g. " (copy)", " (copy 2)"). */
  readonly suffixFor: (attempt: number) => string;
  /** Whether a candidate collides with an existing name (each module compares its own way). */
  readonly isTaken: (candidate: string) => boolean;
}

const FIRST_ATTEMPT = 1;

/** The base shortened (by characters, no trailing space) so base + suffix fits the maximum. */
function withSuffix(base: string, suffix: string, maxLength: number): string {
  const room = maxLength - characterCount(suffix);
  return `${Array.from(base).slice(0, room).join('').trimEnd()}${suffix}`;
}

/**
 * The first free "<base><suffix>" (Sprint 2, T6): exercises' "(custom n)" duplicate name (S1-23)
 * and routines' "(copy n)" name (S2-09) are thin callers. Pure; tries attempts from 1 upwards and
 * always stays within `maxLength` (the base is shortened if needed).
 */
export function firstFreeName(base: string, options: FreeNameOptions): string {
  const { maxLength, suffixFor, isTaken } = options;
  let attempt = FIRST_ATTEMPT;
  let candidate = withSuffix(base, suffixFor(attempt), maxLength);
  while (isTaken(candidate)) {
    attempt += 1;
    candidate = withSuffix(base, suffixFor(attempt), maxLength);
  }
  return candidate;
}
