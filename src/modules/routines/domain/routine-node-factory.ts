import { durationConstant, ZERO_DURATION, type Duration } from '@shared/domain/duration';
import type { InvalidIdError } from '@shared/domain/id';
import { parseRoutineId, type ExerciseId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';
import type { TrackedMetric } from '@shared/domain/tracked-metric';

import {
  parseBlockId,
  parseExerciseStepId,
  parseRestStepId,
  type Block,
  type ExerciseMode,
  type ExerciseSet,
  type ExerciseStep,
  type RestStep,
  type Routine,
  type RoutineNode,
} from './routine';

/**
 * Source of fresh, non-empty id strings for new routines and nodes. The composition root passes
 * `() => idGenerator.next()` (the `IdGenerator` port); tests pass a deterministic sequence. A blank
 * id is a broken contract and throws (programmer error).
 */
export type NodeIdSource = () => string;

/** What a new block contains; every field falls back to the named defaults (S2-04, A5). */
export interface BlockContents {
  readonly label?: string;
  readonly repeat?: number;
  readonly restBetweenRounds?: Duration;
  readonly children?: readonly RoutineNode[];
}

/**
 * **Factory** for new routines and nodes with sensible defaults (S2-04). The single place that
 * knows the defaults: the editor, the templates (S2-08) and `CreateRoutine` all build nodes through
 * it. Every created routine/node gets a new branded id from the `NodeIdSource`.
 *
 * Phase 2 (core-dev, test-first), in this file:
 * - `DEFAULT_BLOCK_ROUNDS = 3`, `DEFAULT_REST_BETWEEN_ROUNDS` (0 s), `DEFAULT_REST_DURATION` (60 s),
 *   `DEFAULT_WORK_DURATION` (30 s), `DEFAULT_REST_AFTER_SET` (0 s) — exported named constants;
 * - `defaultExerciseMode(trackedMetrics): ExerciseMode` — `timed` when the metrics include `time`
 *   but not `reps`, otherwise `reps` (A5);
 * - `createRoutineNodeFactory(newId: NodeIdSource): RoutineNodeFactory`.
 */
export interface RoutineNodeFactory {
  /** A new unsaved routine: empty name and notes, root block with 1 round, 0 s rest, no children (A2). */
  routine(): Routine;
  /** A new block: empty label, 3 rounds, 0 s rest between rounds, no children, unless given. */
  block(contents?: BlockContents): Block;
  /** A new standalone rest, 60 s unless given. */
  rest(duration?: Duration): RestStep;
  /**
   * A new exercise step with the default mode for the exercise's tracked metrics: `timed` → one set
   * of 30 s work; `reps` → one set "until done"; 0 s rest after the set.
   */
  exerciseStep(exerciseId: ExerciseId, trackedMetrics: readonly TrackedMetric[]): ExerciseStep;
  /** A new exercise step with an explicit mode and sets (templates). */
  exerciseStepWith(
    exerciseId: ExerciseId,
    mode: ExerciseMode,
    sets: readonly ExerciseSet[],
  ): ExerciseStep;
}

/** Rounds of a new block (A5). */
export const DEFAULT_BLOCK_ROUNDS = 3;
/** Rest between the rounds of a new block (A5). */
export const DEFAULT_REST_BETWEEN_ROUNDS: Duration = ZERO_DURATION;
/** Duration of a new standalone rest (A5). */
export const DEFAULT_REST_DURATION: Duration = durationConstant(60);
/** Work duration of a new timed set, and of timed sets without one (S2-20). */
export const DEFAULT_WORK_DURATION: Duration = durationConstant(30);
/** Rest after a new set (A5). */
export const DEFAULT_REST_AFTER_SET: Duration = ZERO_DURATION;

/** The root block repeats once and never rests (A2). */
const ROOT_ROUNDS = 1;

/** `timed` when the exercise tracks time but not reps, otherwise `reps` "until done" (A5). */
export function defaultExerciseMode(trackedMetrics: readonly TrackedMetric[]): ExerciseMode {
  return trackedMetrics.includes('time') && !trackedMetrics.includes('reps') ? 'timed' : 'reps';
}

/** The set a new step starts with (and `addSet` uses when a step has no set to copy, S2-04). */
export function defaultExerciseSet(mode: ExerciseMode): ExerciseSet {
  const target = mode === 'timed' ? Object.freeze({ duration: DEFAULT_WORK_DURATION }) : {};
  return Object.freeze({ target: Object.freeze(target), restAfter: DEFAULT_REST_AFTER_SET });
}

/** A blank id from the source is a broken contract of `NodeIdSource` (programmer error). */
function orThrow<T>(result: Result<T, InvalidIdError>): T {
  if (!result.ok) {
    throw new Error(`The node id source returned a blank id: ${result.error.message}`);
  }
  return result.value;
}

/** **Factory** (S2-04): see {@link RoutineNodeFactory}. */
export function createRoutineNodeFactory(newId: NodeIdSource): RoutineNodeFactory {
  const block = (contents: BlockContents = {}): Block =>
    Object.freeze({
      kind: 'block',
      id: orThrow(parseBlockId(newId())),
      label: contents.label ?? '',
      repeat: contents.repeat ?? DEFAULT_BLOCK_ROUNDS,
      restBetweenRounds: contents.restBetweenRounds ?? DEFAULT_REST_BETWEEN_ROUNDS,
      children: Object.freeze([...(contents.children ?? [])]),
    });

  const exerciseStepWith = (
    exerciseId: ExerciseId,
    mode: ExerciseMode,
    sets: readonly ExerciseSet[],
  ): ExerciseStep =>
    Object.freeze({
      kind: 'exercise',
      id: orThrow(parseExerciseStepId(newId())),
      exerciseId,
      mode,
      sets: Object.freeze([...sets]),
    });

  return Object.freeze({
    routine: (): Routine => {
      const id = orThrow(parseRoutineId(newId()));
      const root = block({ repeat: ROOT_ROUNDS, restBetweenRounds: ZERO_DURATION });
      return Object.freeze({ id, name: '', notes: '', root });
    },
    block,
    rest: (duration: Duration = DEFAULT_REST_DURATION): RestStep =>
      Object.freeze({ kind: 'rest', id: orThrow(parseRestStepId(newId())), duration }),
    exerciseStep: (exerciseId: ExerciseId, trackedMetrics: readonly TrackedMetric[]) => {
      const mode = defaultExerciseMode(trackedMetrics);
      return exerciseStepWith(exerciseId, mode, [defaultExerciseSet(mode)]);
    },
    exerciseStepWith,
  });
}
