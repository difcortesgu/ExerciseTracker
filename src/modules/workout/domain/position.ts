import type { RoundPosition, SetPosition } from './timeline';

/**
 * Position of the current step for the player header (S3-08): "Step 7 of 11 · Round 2/3 ·
 * Set 2/4". Pure, no time.
 *
 * Phase 2 (core-dev, test-first), in this file:
 * `positionOf(timeline: Timeline, stepIndex: number, registry: StepKindRegistry): StepPosition |
 * null` — `null` for the lead-in countdown (it is not a played step); counts only played steps
 * (`StepKindStrategy.isPlayedStep`).
 */
export interface StepPosition {
  /** 1-based among played steps. */
  readonly number: number;
  /** Number of played steps (countdown excluded). */
  readonly of: number;
  /** Every enclosing repeating block, outermost first (as the preview). */
  readonly rounds: readonly RoundPosition[];
  /** Work steps with more than one set; `null` otherwise. */
  readonly set: SetPosition | null;
}
