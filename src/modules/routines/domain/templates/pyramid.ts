import { durationConstant, ZERO_DURATION } from '@shared/domain/duration';
import { err, ok } from '@shared/domain/result';

import type { RoutineTemplate } from '../routine-templates';

import { singleExerciseField } from './common-fields';
import {
  allValid,
  durationField,
  parametersError,
  readDuration,
  readExercises,
  readToggle,
  readWholeNumber,
  templateIssue,
  toggleField,
  wholeNumberField,
} from './template-parameters';

export const PYRAMID_DEFAULTS = Object.freeze({
  from: 12,
  to: 6,
  step: 2,
  restAfter: durationConstant(60),
  backAgain: false,
});

const MINIMUM_REPS = 1;
const MINIMUM_STEP = 1;

const repsField = (key: string, label: string, defaultValue: number) =>
  wholeNumberField({ key, label, defaultValue, minimum: MINIMUM_REPS });

const FIELDS = Object.freeze({
  exercise: singleExerciseField(),
  from: repsField('from', 'From (reps)', PYRAMID_DEFAULTS.from),
  to: repsField('to', 'To (reps)', PYRAMID_DEFAULTS.to),
  step: wholeNumberField({
    key: 'step',
    label: 'Step',
    defaultValue: PYRAMID_DEFAULTS.step,
    minimum: MINIMUM_STEP,
  }),
  restAfter: durationField({
    key: 'restAfter',
    label: 'Rest after each set',
    defaultValue: PYRAMID_DEFAULTS.restAfter,
  }),
  backAgain: toggleField({
    key: 'backAgain',
    label: 'Back again',
    defaultValue: PYRAMID_DEFAULTS.backAgain,
  }),
});

/** From `from` towards `to` by `step`; always ends at `to` even when the step does not divide it. */
function pyramidReps(
  from: number,
  to: number,
  step: number,
  backAgain: boolean,
): readonly number[] {
  const direction = Math.sign(to - from);
  const count = Math.floor(Math.abs(to - from) / step);
  const climb = Array.from(
    { length: count + 1 },
    (_unused, index) => from + direction * index * step,
  );
  const oneWay = climb.at(-1) === to ? climb : [...climb, to];
  return backAgain ? [...oneWay, ...oneWay.slice(0, -1).reverse()] : oneWay;
}

/** **Factory** of a pyramid block: one exercise whose sets climb or descend in reps. */
export const PYRAMID_TEMPLATE: RoutineTemplate = Object.freeze<RoutineTemplate>({
  key: 'pyramid',
  name: 'Pyramid',
  description: 'One exercise with sets that go down (or up) in reps, optionally back again.',
  fields: Object.freeze([
    FIELDS.exercise,
    FIELDS.from,
    FIELDS.to,
    FIELDS.step,
    FIELDS.restAfter,
    FIELDS.backAgain,
  ]),
  create(factory, values) {
    const readings = [
      readExercises(FIELDS.exercise, values),
      readWholeNumber(FIELDS.from, values),
      readWholeNumber(FIELDS.to, values),
      readWholeNumber(FIELDS.step, values),
      readDuration(FIELDS.restAfter, values),
      readToggle(FIELDS.backAgain, values),
    ] as const;
    const [, from, to] = readings;
    const sameEnds =
      from.ok && to.ok && from.value === to.value
        ? [templateIssue('routines.templateSameEnds', FIELDS.to.key)]
        : [];
    if (!allValid(readings) || sameEnds.length > 0) return err(parametersError(readings, sameEnds));
    const [exercise, start, end, step, restAfter, backAgain] = readings;
    const sets = pyramidReps(start.value, end.value, step.value, backAgain.value).map((reps) =>
      Object.freeze({ target: Object.freeze({ reps }), restAfter: restAfter.value }),
    );
    return ok(
      factory.block({
        label: PYRAMID_TEMPLATE.name,
        repeat: 1,
        restBetweenRounds: ZERO_DURATION,
        children: exercise.value.map(({ exerciseId }) =>
          factory.exerciseStepWith(exerciseId, 'reps', sets),
        ),
      }),
    );
  },
});
