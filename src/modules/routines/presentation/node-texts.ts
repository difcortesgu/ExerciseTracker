import { isPositiveDuration, toSeconds, type Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import type { TrackedMetric } from '@shared/domain/tracked-metric';
import { countText, formatDurationProse } from '@shared/ui';

import type { Block, RoutineNode } from '../domain/routine';
import type { MoveDestination } from '../domain/routine-edits';
import type { RoutineExercise, RoutineExercises } from '../application/routine-dtos';

/** UI-only names of nodes and their parts (A1); everything numeric comes from the routine itself. */
export const UNNAMED_BLOCK = 'Block';
export const REST_NAME = 'Rest';
export const TOP_LEVEL = 'Top level';
export const CUSTOM_BADGE = 'Custom';
const DELETED_SUFFIX = ' (deleted)';
const EXERCISE_NOT_FOUND = 'Exercise not found';
/** Shown until the exercise has been looked up (right after it was added). */
const EXERCISE_LOADING = 'Exercise';
const PATH_SEPARATOR = ' › ';

export function blockName(block: Block): string {
  return block.label.length === 0 ? UNNAMED_BLOCK : block.label;
}

/** An existing exercise's name; an archived one is "<name> (deleted)" (decision Q2). */
export function exerciseDisplayName(
  exercise: Extract<RoutineExercise, { status: 'available' }>,
): string {
  return exercise.isArchived ? `${exercise.name}${DELETED_SUFFIX}` : exercise.name;
}

/** How an exercise step's exercise is shown (S2-20, decision Q2). */
export interface ExerciseView {
  readonly name: string;
  readonly status: 'loading' | 'available' | 'archived' | 'unknown';
  readonly isCustom: boolean;
  readonly trackedMetrics: readonly TrackedMetric[];
}

export function exerciseView(exerciseId: ExerciseId, exercises: RoutineExercises): ExerciseView {
  const exercise = exercises.get(exerciseId);
  if (exercise === undefined) {
    return { name: EXERCISE_LOADING, status: 'loading', isCustom: false, trackedMetrics: [] };
  }
  if (exercise.status === 'unknown') {
    return { name: EXERCISE_NOT_FOUND, status: 'unknown', isCustom: false, trackedMetrics: [] };
  }
  return {
    name: exerciseDisplayName(exercise),
    status: exercise.isArchived ? 'archived' : 'available',
    isCustom: exercise.isCustom,
    trackedMetrics: exercise.trackedMetrics,
  };
}

/** The short name of any node, used in its controls' accessibility labels ("Rest 20 s"). */
export function nodeName(node: RoutineNode, exercises: RoutineExercises): string {
  switch (node.kind) {
    case 'block':
      return blockName(node);
    case 'rest':
      return `${REST_NAME} ${durationText(node.duration)}`;
    case 'exercise':
      return exerciseView(node.exerciseId, exercises).name;
  }
}

export const durationText = (duration: Duration): string =>
  formatDurationProse(toSeconds(duration));

export const roundsText = (rounds: number): string => countText(rounds, 'round');

export const itemsText = (count: number): string => countText(count, 'item');

/** "1 min 30 s rest between rounds"; `null` when there is none (S2-18). */
export function restBetweenRoundsText(block: Block): string | null {
  return isPositiveDuration(block.restBetweenRounds)
    ? `${durationText(block.restBetweenRounds)} rest between rounds`
    : null;
}

/** The one-line summary of a collapsed block: "3 rounds · 3 items" (S2-18). */
export function collapsedSummary(block: Block): string {
  return `${roundsText(block.repeat)} · ${itemsText(block.children.length)}`;
}

/** "Block 'Warm-up', level 2, 3 rounds" (S2-18). */
export function blockAccessibilityLabel(block: Block, level: number): string {
  const name = block.label.length === 0 ? UNNAMED_BLOCK : `${UNNAMED_BLOCK} '${block.label}'`;
  return `${name}, level ${level}, ${roundsText(block.repeat)}`;
}

/** "Top level" or "Main circuit › Finisher" (S2-19). */
export function destinationText(destination: MoveDestination): string {
  return destination.isTopLevel
    ? TOP_LEVEL
    : destination.labels
        .map((label) => (label.length === 0 ? UNNAMED_BLOCK : label))
        .join(PATH_SEPARATOR);
}
