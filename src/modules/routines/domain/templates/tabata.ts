import { durationConstant } from '@shared/domain/duration';
import { err, ok } from '@shared/domain/result';

import type { RoutineTemplate } from '../routine-templates';

import { roundsField, singleExerciseField, timedSet } from './common-fields';
import {
  allValid,
  durationField,
  parametersError,
  readDuration,
  readExercises,
  readWholeNumber,
} from './template-parameters';

/** Classic Tabata: 8 rounds of 20 s work and 10 s rest (A8: no rest after the last round). */
export const TABATA_DEFAULTS = Object.freeze({
  rounds: 8,
  work: durationConstant(20),
  rest: durationConstant(10),
});

const FIELDS = Object.freeze({
  exercise: singleExerciseField(),
  rounds: roundsField(TABATA_DEFAULTS.rounds),
  work: durationField({ key: 'work', label: 'Work', defaultValue: TABATA_DEFAULTS.work }),
  rest: durationField({ key: 'rest', label: 'Rest', defaultValue: TABATA_DEFAULTS.rest }),
});

/** **Factory** of a Tabata block: one timed exercise repeated with a rest between rounds. */
export const TABATA_TEMPLATE: RoutineTemplate = Object.freeze<RoutineTemplate>({
  key: 'tabata',
  name: 'Tabata',
  description: 'Short bursts of work with a short rest, repeated for several rounds.',
  fields: Object.freeze([FIELDS.exercise, FIELDS.rounds, FIELDS.work, FIELDS.rest]),
  create(factory, values) {
    const readings = [
      readExercises(FIELDS.exercise, values),
      readWholeNumber(FIELDS.rounds, values),
      readDuration(FIELDS.work, values),
      readDuration(FIELDS.rest, values),
    ] as const;
    if (!allValid(readings)) return err(parametersError(readings));
    const [exercise, rounds, work, rest] = readings;
    return ok(
      factory.block({
        label: TABATA_TEMPLATE.name,
        repeat: rounds.value,
        restBetweenRounds: rest.value,
        children: exercise.value.map(({ exerciseId }) =>
          factory.exerciseStepWith(exerciseId, 'timed', [timedSet(work.value)]),
        ),
      }),
    );
  },
});
