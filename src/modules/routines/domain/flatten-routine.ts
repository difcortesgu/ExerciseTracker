import { isPositiveDuration, type Duration } from '@shared/domain/duration';

import type { Block, ExerciseSet, ExerciseStep, RestStep, RoutineNode } from './routine';
import type {
  PlannedRest,
  PlannedStep,
  PlannedWork,
  RestOrigin,
  RoundPosition,
  StepList,
} from './step-list';
import type { NodePath, ValidatedRoutine } from './validate-routine';

/**
 * **The** flattening of a routine (S2-01, S2-06, ADR-005 §1): the one place that expands rounds and
 * sets into the linear step list the preview shows and the Sprint 3 timer plays (Visitor-like
 * recursive expansion over the Composite; the exhaustive switch on node kind lives here, inside the
 * routines module). Pure, deterministic, frozen output.
 *
 * Only validated routines are accepted (A7), so no 0 rounds, empty block, 0 s timed set or 0 s
 * standalone rest can reach it and no emitted step lasts zero.
 */
export function flattenRoutine(routine: ValidatedRoutine): StepList {
  const steps = expandNode(routine.root, Object.freeze([]), Object.freeze([]));
  const last = steps.at(-1);
  // A rest generated from a set is dropped when nothing follows it (the routine's end).
  const playable =
    last?.kind === 'rest' && last.restOrigin === 'afterSet' ? steps.slice(0, -1) : steps;
  return Object.freeze(playable);
}

interface Origin {
  readonly path: NodePath;
  readonly rounds: readonly RoundPosition[];
}

function expandNode(
  node: RoutineNode,
  path: NodePath,
  rounds: readonly RoundPosition[],
): readonly PlannedStep[] {
  switch (node.kind) {
    case 'block':
      return expandBlock(node, { path, rounds });
    case 'exercise':
      return expandExerciseStep(node, { path, rounds });
    case 'rest':
      return [restStep('standalone', node.duration, { path, rounds }, node)];
  }
}

function expandBlock(block: Block, { path, rounds }: Origin): readonly PlannedStep[] {
  return Array.from({ length: block.repeat }, (_unused, round) => {
    const number = round + 1;
    const roundsHere: readonly RoundPosition[] =
      block.repeat > 1
        ? Object.freeze([...rounds, Object.freeze({ blockId: block.id, number, of: block.repeat })])
        : rounds;
    const children = block.children.flatMap((child, index) =>
      expandNode(child, Object.freeze([...path, index]), roundsHere),
    );
    const restsAfter =
      number < block.repeat && isPositiveDuration(block.restBetweenRounds)
        ? [restStep('betweenRounds', block.restBetweenRounds, { path, rounds: roundsHere }, null)]
        : [];
    return [...children, ...restsAfter];
  }).flat();
}

function expandExerciseStep(step: ExerciseStep, origin: Origin): readonly PlannedStep[] {
  return step.sets.flatMap((set, index) => {
    const work = workStep(step, set, { number: index + 1, of: step.sets.length }, origin);
    return isPositiveDuration(set.restAfter)
      ? [work, restStep('afterSet', set.restAfter, origin, null)]
      : [work];
  });
}

/**
 * Validation guarantees every set of a timed step has a work duration; the type cannot say so, so a
 * set plays as timed work exactly when its step is timed and it has a duration.
 */
function workStep(
  step: ExerciseStep,
  set: ExerciseSet,
  position: { readonly number: number; readonly of: number },
  { path, rounds }: Origin,
): PlannedWork {
  const common = {
    path,
    rounds,
    exerciseStepId: step.id,
    exerciseId: step.exerciseId,
    set: Object.freeze(position),
    target: set.target,
  };
  const duration = step.mode === 'timed' ? set.target.duration : undefined;
  return duration === undefined
    ? Object.freeze({ kind: 'work-reps', ...common, reps: set.target.reps ?? null })
    : Object.freeze({ kind: 'work-timed', ...common, duration });
}

function restStep(
  restOrigin: RestOrigin,
  duration: Duration,
  { path, rounds }: Origin,
  rest: RestStep | null,
): PlannedRest {
  return Object.freeze({
    kind: 'rest',
    restOrigin,
    duration,
    path,
    rounds,
    restStepId: rest?.id ?? null,
  });
}
