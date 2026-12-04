import { durationConstant, ZERO_DURATION } from '@shared/domain/duration';
import { err, ok } from '@shared/domain/result';

import type { RoutineTemplate } from '../routine-templates';

import { roundsField, timedSet } from './common-fields';
import {
  allValid,
  durationField,
  exercisesField,
  parametersError,
  readDuration,
  readExercises,
  readWholeNumber,
} from './template-parameters';

/** Every minute on the minute for 10 minutes (A9: each minute is a timed step). */
export const EMOM_DEFAULTS = Object.freeze({ rounds: 10, interval: durationConstant(60) });

const FIELDS = Object.freeze({
  exercises: exercisesField({
    key: 'exercises',
    label: 'Exercises',
    minimum: 1,
    maximum: null,
    withRepsTarget: true,
  }),
  rounds: roundsField(EMOM_DEFAULTS.rounds),
  interval: durationField({
    key: 'interval',
    label: 'Interval',
    defaultValue: EMOM_DEFAULTS.interval,
  }),
});

/**
 * **Factory** of an EMOM block (A9): per round, one timed step per exercise lasting the interval and
 * carrying its reps target; the user does the reps and rests for the rest of the interval.
 */
export const EMOM_TEMPLATE: RoutineTemplate = Object.freeze<RoutineTemplate>({
  key: 'emom',
  name: 'EMOM',
  description: 'Every minute on the minute: do the reps, rest for the rest of the interval.',
  fields: Object.freeze([FIELDS.exercises, FIELDS.rounds, FIELDS.interval]),
  create(factory, values) {
    const readings = [
      readExercises(FIELDS.exercises, values),
      readWholeNumber(FIELDS.rounds, values),
      readDuration(FIELDS.interval, values),
    ] as const;
    if (!allValid(readings)) return err(parametersError(readings));
    const [exercises, rounds, interval] = readings;
    return ok(
      factory.block({
        label: EMOM_TEMPLATE.name,
        repeat: rounds.value,
        restBetweenRounds: ZERO_DURATION,
        children: exercises.value.map(({ exerciseId, reps }) =>
          factory.exerciseStepWith(exerciseId, 'timed', [timedSet(interval.value, reps)]),
        ),
      }),
    );
  },
});
