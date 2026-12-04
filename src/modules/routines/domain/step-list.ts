import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';

import type { BlockId, ExerciseStepId, RestStepId, SetTarget } from './routine';
import type { NodePath } from './validate-routine';

/**
 * The **step list** (S2-01, ADR-005 §1, ADR-002 §2): a validated routine flattened into the linear,
 * immutable sequence the preview shows and the Sprint 3 timer plays. Produced by exactly one
 * function, so preview and timer can never disagree (DRY).
 *
 * Phase 2 (core-dev, test-first), in `flatten-routine.ts`:
 * `flattenRoutine(routine: ValidatedRoutine): StepList` — pure, deterministic, frozen output.
 * Rules: a block's children appear `repeat` times; `restBetweenRounds` > 0 between rounds, never
 * after the last round; each set is one work step followed by its `restAfter` when > 0; a rest
 * generated from a set (`afterSet`) is dropped when nothing follows it (the routine's end); a
 * standalone rest is always emitted; no step has a zero duration (validation guarantees it).
 *
 * Sprint 3 extends these types (new kinds such as `countdown` are added by `workout` around the
 * list, new fields are added, existing ones never change meaning).
 */

/** "Round 2 of 3" of one enclosing block that repeats (`repeat` > 1); `number` is 1-based. */
export interface RoundPosition {
  readonly blockId: BlockId;
  readonly number: number;
  readonly of: number;
}

/** "Set 2 of 4"; `number` is 1-based (`sets[number - 1]` of the exercise step). */
export interface SetPosition {
  readonly number: number;
  readonly of: number;
}

/** Where a step comes from, for labels ("Round 2/3 · 1/2"), "Next: …", set logging and jumps. */
interface StepOrigin {
  /** Path of the originating node: the exercise step, the block (between rounds) or the rest. */
  readonly path: NodePath;
  /** One entry per enclosing block with `repeat` > 1, outermost first. */
  readonly rounds: readonly RoundPosition[];
}

/** Work for a fixed duration (timed mode). `target.reps` may be set for display (EMOM, A9). */
export interface PlannedTimedWork extends StepOrigin {
  readonly kind: 'work-timed';
  readonly exerciseStepId: ExerciseStepId;
  readonly exerciseId: ExerciseId;
  readonly set: SetPosition;
  readonly duration: Duration;
  readonly target: SetTarget;
}

/** Work until the user is done (reps mode); no fixed duration. */
export interface PlannedRepsWork extends StepOrigin {
  readonly kind: 'work-reps';
  readonly exerciseStepId: ExerciseStepId;
  readonly exerciseId: ExerciseId;
  readonly set: SetPosition;
  /** The reps target; `null` = "until done". */
  readonly reps: number | null;
  readonly target: SetTarget;
}

/** Why a rest is in the list (the preview labels it: "after set", "between rounds"). */
export type RestOrigin = 'afterSet' | 'betweenRounds' | 'standalone';

export interface PlannedRest extends StepOrigin {
  readonly kind: 'rest';
  readonly restOrigin: RestOrigin;
  readonly duration: Duration;
  /** The standalone rest node; `null` for rests generated from a set or a block. */
  readonly restStepId: RestStepId | null;
}

export type PlannedWork = PlannedTimedWork | PlannedRepsWork;

export type PlannedStep = PlannedWork | PlannedRest;

export type StepList = readonly PlannedStep[];
