import type { PlannedRest, PlannedStep, PlannedWork, WorkoutPlan } from '@modules/routines';

import {
  createTimeline,
  type PlayedStep,
  type RestStep,
  type Timeline,
  type TimelineExercise,
  type WorkStep,
} from '../domain/timeline';

/**
 * **Data Mapper** (S3-05, ADR-005 §1, ADR-006 §8): the routines plan → the workout timeline, one
 * timeline step per planned step, in order, behind the lead-in countdown (`createTimeline`). No
 * tree walking: the step list already is the one flattening. Names and tracked metrics come from
 * the plan's resolved exercises; readiness guarantees each is there, so a missing one is a
 * programmer error.
 */
export function planToTimeline(plan: WorkoutPlan): Timeline {
  return createTimeline(plan.steps.map((step) => mapStep(step, plan)));
}

function mapStep(step: PlannedStep, plan: WorkoutPlan): PlayedStep {
  return step.kind === 'rest' ? mapRest(step) : mapWork(step, exerciseOf(step, plan));
}

function exerciseOf(step: PlannedWork, plan: WorkoutPlan): TimelineExercise {
  const reference = plan.exercises.get(step.exerciseId);
  if (reference === undefined) {
    throw new Error(`A workout plan refers to the unresolved exercise "${step.exerciseId}".`);
  }
  return Object.freeze({
    id: reference.id,
    name: reference.name,
    trackedMetrics: reference.trackedMetrics,
  });
}

function mapWork(step: PlannedWork, exercise: TimelineExercise): WorkStep {
  const common = {
    path: step.path,
    rounds: step.rounds,
    exercise,
    exerciseStepId: step.exerciseStepId,
    set: step.set,
    target: step.target,
  };
  return Object.freeze(
    step.kind === 'work-timed'
      ? { kind: step.kind, duration: step.duration, ...common }
      : { kind: step.kind, duration: null, reps: step.reps, ...common },
  );
}

function mapRest(step: PlannedRest): RestStep {
  return Object.freeze({
    kind: step.kind,
    duration: step.duration,
    restOrigin: step.restOrigin,
    restStepId: step.restStepId,
    path: step.path,
    rounds: step.rounds,
  });
}
