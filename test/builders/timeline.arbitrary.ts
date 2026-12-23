import * as fc from 'fast-check';

import type { PlayedStep, Timeline } from '@modules/workout/domain/timeline';
import { createTimeline } from '@modules/workout/domain/timeline';

import { seconds } from './builder-support';
import {
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimelineExercise,
} from './timeline.builder';

/**
 * fast-check arbitraries of workout timelines (S3-04 to S3-09 property tests): random lists of
 * timed work, rep-based work and rests of whole seconds (short ones included, so 3-2-1 ticks that
 * do not fit are exercised), behind a lead-in countdown, built through `createTimeline`.
 */

const LIMITS = Object.freeze({
  maxSteps: 8,
  maxStepSeconds: 60,
  maxLeadInSeconds: 10,
  maxReps: 30,
  exerciseCount: 3,
});

const stepSeconds = fc.integer({ min: 1, max: LIMITS.maxStepSeconds });
const exerciseNumber = fc.integer({ min: 1, max: LIMITS.exerciseCount });
const exerciseOf = (number: number) => ({
  exercise: aTimelineExercise(`exercise-${number}`, `Exercise ${number}`, ['reps', 'weight']),
  exerciseStepId: `step-${number}`,
});

export const aPlayedStep = (): fc.Arbitrary<PlayedStep> =>
  fc.oneof(
    fc
      .record({ exercise: exerciseNumber, seconds: stepSeconds })
      .map(({ exercise, seconds: length }) =>
        aTimedWorkStep({ ...exerciseOf(exercise), seconds: length }),
      ),
    fc
      .record({
        exercise: exerciseNumber,
        reps: fc.option(fc.integer({ min: 1, max: LIMITS.maxReps }), { nil: null }),
      })
      .map(({ exercise, reps }) => aRepsWorkStep({ ...exerciseOf(exercise), reps })),
    stepSeconds.map((length) => aRestTimelineStep({ seconds: length })),
  );

export const aPlayedStepList = (): fc.Arbitrary<readonly PlayedStep[]> =>
  fc.array(aPlayedStep(), { maxLength: LIMITS.maxSteps });

/** A timeline with a random lead-in of 1 to 10 s (the default 5 s included). */
export const aWorkoutTimeline = (): fc.Arbitrary<Timeline> =>
  fc
    .record({
      steps: aPlayedStepList(),
      leadIn: fc.integer({ min: 1, max: LIMITS.maxLeadInSeconds }),
    })
    .map(({ steps, leadIn }) => createTimeline(steps, seconds(leadIn)));
