import { durationConstant, ZERO_DURATION } from '@shared/domain/duration';
import { err, ok } from '@shared/domain/result';

import type { RoutineTemplate } from '../routine-templates';

import { roundsField } from './common-fields';
import {
  allValid,
  durationField,
  exercisesField,
  parametersError,
  readDuration,
  readExercises,
  readWholeNumber,
  wholeNumberField,
} from './template-parameters';

export const SUPERSET_DEFAULTS = Object.freeze({
  rounds: 3,
  reps: 10,
  restBetweenRounds: durationConstant(90),
});

const MINIMUM_REPS = 1;

const FIELDS = Object.freeze({
  exercises: exercisesField({
    key: 'exercises',
    label: 'Exercises',
    minimum: 2,
    maximum: null,
    withRepsTarget: false,
  }),
  rounds: roundsField(SUPERSET_DEFAULTS.rounds),
  reps: wholeNumberField({
    key: 'reps',
    label: 'Reps',
    defaultValue: SUPERSET_DEFAULTS.reps,
    minimum: MINIMUM_REPS,
  }),
  restBetweenRounds: durationField({
    key: 'restBetweenRounds',
    label: 'Rest between rounds',
    defaultValue: SUPERSET_DEFAULTS.restBetweenRounds,
  }),
});

/** **Factory** of a superset block: two or more exercises back to back, resting between rounds. */
export const SUPERSET_TEMPLATE: RoutineTemplate = Object.freeze<RoutineTemplate>({
  key: 'superset',
  name: 'Superset',
  description: 'Two or more exercises back to back, then a rest, for several rounds.',
  fields: Object.freeze([FIELDS.exercises, FIELDS.rounds, FIELDS.reps, FIELDS.restBetweenRounds]),
  create(factory, values) {
    const readings = [
      readExercises(FIELDS.exercises, values),
      readWholeNumber(FIELDS.rounds, values),
      readWholeNumber(FIELDS.reps, values),
      readDuration(FIELDS.restBetweenRounds, values),
    ] as const;
    if (!allValid(readings)) return err(parametersError(readings));
    const [exercises, rounds, reps, rest] = readings;
    const set = Object.freeze({
      target: Object.freeze({ reps: reps.value }),
      restAfter: ZERO_DURATION,
    });
    return ok(
      factory.block({
        label: SUPERSET_TEMPLATE.name,
        repeat: rounds.value,
        restBetweenRounds: rest.value,
        children: exercises.value.map(({ exerciseId }) =>
          factory.exerciseStepWith(exerciseId, 'reps', [set]),
        ),
      }),
    );
  },
});
