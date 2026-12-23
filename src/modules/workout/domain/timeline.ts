import type { Distance } from '@shared/domain/distance';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import type { TrackedMetric } from '@shared/domain/tracked-metric';
import type { Weight } from '@shared/domain/weight';

import { PRE_START_COUNTDOWN } from './workout-constants';

/**
 * The **timeline** (S3-04, ADR-006 §T1/§T3): the workout's own immutable, linear list of engine
 * steps. Mapped 1:1 from the routines step list by the application layer (S3-05,
 * `plan-to-timeline.ts`) with the lead-in `countdown` in front; no tree walking in `workout`
 * (ADR-005 §1). Module domains may not import each other (ADR-001 §2), so these types mirror the
 * routines `PlannedStep` fields structurally instead of importing them: the routines branded ids
 * are assignable to the plain `string` fields below without casts.
 *
 * **Factory:** `createTimeline` builds the frozen timeline; `stepAfter` answers "Next: …".
 */

/**
 * What the timer engine needs from any step, whatever its kind: the kind (the registry key,
 * `step-kind.ts`) and its planned duration (`null` = open-ended, waits for Done). The engine is
 * generic over steps extending this, so a test can play a timeline with an extra kind (S3-04).
 */
export interface EngineStep {
  readonly kind: string;
  readonly duration: Duration | null;
}

/** An id of a routines node (exercise step, rest step, block); opaque to `workout`. */
export type PlanNodeId = string;

/** "Round 2 of 3" of one enclosing block that repeats; 1-based (mirrors routines `RoundPosition`). */
export interface RoundPosition {
  readonly blockId: PlanNodeId;
  readonly number: number;
  readonly of: number;
}

/** "Set 2 of 4"; 1-based. */
export interface SetPosition {
  readonly number: number;
  readonly of: number;
}

/** Where a played step comes from: node path and enclosing rounds, outermost first. */
export interface StepOrigin {
  readonly path: readonly number[];
  readonly rounds: readonly RoundPosition[];
}

/** The exercise of a work step, resolved once from the plan (name for display and voice). */
export interface TimelineExercise {
  readonly id: ExerciseId;
  readonly name: string;
  readonly trackedMetrics: readonly TrackedMetric[];
}

/** Per-set targets (mirrors routines `SetTarget`); every field optional. */
export interface WorkTarget {
  readonly reps?: number;
  readonly weight?: Weight;
  readonly duration?: Duration;
  readonly distance?: Distance;
}

/** The lead-in "Get ready" step; never shown as "next", not counted in "Step n of N". */
export interface CountdownStep extends EngineStep {
  readonly kind: 'countdown';
  readonly duration: Duration;
}

interface WorkStepFields extends StepOrigin {
  readonly exercise: TimelineExercise;
  readonly exerciseStepId: PlanNodeId;
  readonly set: SetPosition;
  readonly target: WorkTarget;
}

/** Work for a fixed duration. */
export interface TimedWorkStep extends EngineStep, WorkStepFields {
  readonly kind: 'work-timed';
  readonly duration: Duration;
}

/** Work until Done; `reps` is the target, `null` = "until done". */
export interface RepsWorkStep extends EngineStep, WorkStepFields {
  readonly kind: 'work-reps';
  readonly duration: null;
  readonly reps: number | null;
}

export type RestOrigin = 'afterSet' | 'betweenRounds' | 'standalone';

export interface RestStep extends EngineStep, StepOrigin {
  readonly kind: 'rest';
  readonly duration: Duration;
  readonly restOrigin: RestOrigin;
  readonly restStepId: PlanNodeId | null;
}

export type WorkStep = TimedWorkStep | RepsWorkStep;

/** A step mapped from the step list (everything but the lead-in). */
export type PlayedStep = WorkStep | RestStep;

export type TimelineStep = CountdownStep | PlayedStep;

export type StepKind = TimelineStep['kind'];

/** Immutable list of steps; `steps[0]` is the countdown for timelines built by `createTimeline`. */
export interface Timeline<S extends EngineStep = TimelineStep> {
  readonly steps: readonly S[];
}

/** **Factory** (S3-04): the frozen timeline, `steps[0]` the lead-in countdown, then `steps` in order. */
export function createTimeline(
  steps: readonly PlayedStep[],
  leadIn: Duration = PRE_START_COUNTDOWN,
): Timeline {
  const countdown: CountdownStep = Object.freeze({ kind: 'countdown', duration: leadIn });
  return Object.freeze({ steps: Object.freeze([countdown, ...steps]) });
}

/**
 * The step after `index` ("Next: …"), `null` after the last one. The countdown is only ever at
 * index 0, so it is never "next".
 */
export function stepAfter<S extends EngineStep>(timeline: Timeline<S>, index: number): S | null {
  return timeline.steps[index + 1] ?? null;
}
