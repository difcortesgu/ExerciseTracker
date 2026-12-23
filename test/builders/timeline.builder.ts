import { planToTimeline } from '@modules/workout/application/plan-to-timeline';
import type {
  PlayedStep,
  RepsWorkStep,
  RestOrigin,
  RestStep,
  RoundPosition,
  SetPosition,
  TimedWorkStep,
  Timeline,
  TimelineExercise,
  WorkTarget,
} from '@modules/workout/domain/timeline';
import { createTimeline } from '@modules/workout/domain/timeline';
import type { TrackedMetric } from '@shared/domain/tracked-metric';

import { seconds } from './builder-support';
import { exerciseIdOf } from './exercise.builder';
import { aWorkoutPlan } from './workout-plan.builder';

/**
 * Builders of workout timeline steps and timelines (S3-04). Steps are plain immutable data (the
 * timeline has no per-step factory); timelines are built through the domain `createTimeline`, so
 * the lead-in countdown is always in front. Defaults follow the demo routine (Pushups 40 s,
 * Squats 12 reps, rests of 20 s and 90 s).
 */

export const aTimelineExercise = (
  id = 'pushups',
  name = 'Pushups',
  trackedMetrics: readonly TrackedMetric[] = ['reps'],
): TimelineExercise =>
  Object.freeze({ id: exerciseIdOf(id), name, trackedMetrics: Object.freeze([...trackedMetrics]) });

/** "Round `number` of `of`" of the block `blockId`. */
export const aRound = (blockId: string, number: number, of: number): RoundPosition =>
  Object.freeze({ blockId, number, of });

interface OriginOptions {
  readonly path?: readonly number[];
  readonly rounds?: readonly RoundPosition[];
}

interface WorkStepOptions extends OriginOptions {
  readonly exercise?: TimelineExercise;
  readonly exerciseStepId?: string;
  readonly set?: SetPosition;
  readonly target?: WorkTarget;
}

const origin = ({ path = [0], rounds = [] }: OriginOptions) => ({
  path: Object.freeze([...path]),
  rounds: Object.freeze([...rounds]),
});

const workFields = (options: WorkStepOptions) => {
  const exercise = options.exercise ?? aTimelineExercise();
  return {
    ...origin(options),
    exercise,
    exerciseStepId: options.exerciseStepId ?? `${exercise.id}-step`,
    set: Object.freeze({ ...(options.set ?? { number: 1, of: 1 }) }),
  };
};

/** A timed work step ("Pushups 40 s"). */
export const aTimedWorkStep = (
  options: WorkStepOptions & { readonly seconds?: number } = {},
): TimedWorkStep => {
  const duration = seconds(options.seconds ?? 40);
  return Object.freeze({
    kind: 'work-timed',
    ...workFields(options),
    duration,
    target: Object.freeze({ ...(options.target ?? { duration }) }),
  });
};

/** A rep-based work step ("Squats 12 reps"; `reps: null` = "until done"). */
export const aRepsWorkStep = (
  options: WorkStepOptions & { readonly reps?: number | null } = {},
): RepsWorkStep => {
  const reps = options.reps === undefined ? 12 : options.reps;
  return Object.freeze({
    kind: 'work-reps',
    ...workFields({
      exercise: aTimelineExercise('bodyweight-squat', 'Bodyweight Squat'),
      ...options,
    }),
    duration: null,
    reps,
    target: Object.freeze({ ...(options.target ?? (reps === null ? {} : { reps })) }),
  });
};

/** A rest step ("Rest 20 s"); a standalone rest refers to its node. */
export const aRestTimelineStep = (
  options: OriginOptions & { readonly seconds?: number; readonly restOrigin?: RestOrigin } = {},
): RestStep => {
  const restOrigin = options.restOrigin ?? 'standalone';
  return Object.freeze({
    kind: 'rest',
    ...origin(options),
    duration: seconds(options.seconds ?? 20),
    restOrigin,
    restStepId: restOrigin === 'standalone' ? 'rest-step' : null,
  });
};

/** A timeline of `steps` behind the default lead-in countdown. */
export const aTimeline = (...steps: readonly PlayedStep[]): Timeline => createTimeline(steps);

/**
 * The demo routine's timeline (S3-05): Get ready 5 s · Pushups 40 s · Rest 20 s · Bodyweight Squat
 * 12 reps · Rest 90 s between rounds · … (12 steps), mapped by the real `planToTimeline`.
 */
export const aDemoTimeline = (): Timeline => planToTimeline(aWorkoutPlan().build());
