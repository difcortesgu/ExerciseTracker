/**
 * Text rules shared by every module that stores user-entered names (Sprint 2, ADR-005 §9, T6):
 * exercises (names, vocabulary values) and routines (names, block labels). Moved from
 * `exercises/domain/comparison-key.ts`, which re-exports them so the exercises API is unchanged.
 * The converter in `tooling/exercise-db/text.js` has a build-time copy pinned by the same examples.
 */

const WHITESPACE_RUN = /\s+/g;

/** Trims and collapses inner whitespace runs to one space; keeps case and accents (S1-08). */
export function normaliseDisplayText(raw: string): string {
  return raw.replace(WHITESPACE_RUN, ' ').trim();
}

/** Length in characters (code points), as users count them: "💪" is one, not two UTF-16 units. */
export function characterCount(text: string): number {
  return Array.from(text).length;
}
