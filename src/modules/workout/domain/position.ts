import { stepAt } from './engine-support';
import type { StepKindRegistry } from './step-kind';
import type { RoundPosition, SetPosition, Timeline, TimelineStep } from './timeline';

/**
 * Position of the current step for the player header (S3-08): "Step 7 of 11 · Round 2/3 ·
 * Set 2/4". Pure, no time.
 *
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

/** "Set s/S" only for a work step with more than one set. */
const setOf = (step: TimelineStep): SetPosition | null =>
  'set' in step && step.set.of > 1 ? step.set : null;

export function positionOf(
  timeline: Timeline,
  stepIndex: number,
  registry: StepKindRegistry,
): StepPosition | null {
  const step = stepAt(timeline, stepIndex);
  const isPlayed = (candidate: TimelineStep) => registry.strategyFor(candidate.kind).isPlayedStep;
  if (!isPlayed(step) || !('rounds' in step)) return null;
  return Object.freeze({
    number: timeline.steps.slice(0, stepIndex + 1).filter(isPlayed).length,
    of: timeline.steps.filter(isPlayed).length,
    rounds: step.rounds,
    set: setOf(step),
  });
}
