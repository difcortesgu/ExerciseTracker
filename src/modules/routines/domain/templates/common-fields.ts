import { ZERO_DURATION, type Duration } from '@shared/domain/duration';

import type { ExerciseSet } from '../routine';

import {
  exercisesField,
  wholeNumberField,
  type ExercisesField,
  type WholeNumberField,
} from './template-parameters';

/** Fields and pieces several templates share (rule of three: rounds in Tabata, EMOM, Superset). */

const MINIMUM_ROUNDS = 1;

export const roundsField = (defaultValue: number): WholeNumberField =>
  wholeNumberField({ key: 'rounds', label: 'Rounds', defaultValue, minimum: MINIMUM_ROUNDS });

/** Exactly one exercise (Tabata, Pyramid). */
export const singleExerciseField = (): ExercisesField =>
  exercisesField({
    key: 'exercise',
    label: 'Exercise',
    minimum: 1,
    maximum: 1,
    withRepsTarget: false,
  });

/** One timed set of `work` with no rest after it (the template's block rests between rounds). */
export const timedSet = (work: Duration, reps?: number): ExerciseSet =>
  Object.freeze({
    target: Object.freeze(reps === undefined ? { duration: work } : { reps, duration: work }),
    restAfter: ZERO_DURATION,
  });
