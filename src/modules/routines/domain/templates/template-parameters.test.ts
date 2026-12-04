import { durationConstant, ZERO_DURATION } from '@shared/domain/duration';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import {
  allValid,
  durationField,
  exercisesField,
  parametersError,
  readDuration,
  readExercises,
  readToggle,
  readWholeNumber,
  templateIssue,
  toggleField,
  wholeNumberField,
} from './template-parameters';

const ROUNDS = wholeNumberField({ key: 'rounds', label: 'Rounds', defaultValue: 8, minimum: 1 });
const WORK = durationField({ key: 'work', label: 'Work', defaultValue: durationConstant(20) });
const BACK = toggleField({ key: 'back', label: 'Back again', defaultValue: false });
const ONE_EXERCISE = exercisesField({
  key: 'exercise',
  label: 'Exercise',
  minimum: 1,
  maximum: 1,
  withRepsTarget: false,
});
const EXERCISES = exercisesField({
  key: 'exercises',
  label: 'Exercises',
  minimum: 1,
  maximum: null,
  withRepsTarget: true,
});

const slot = (id: string, reps?: number) =>
  reps === undefined ? { exerciseId: exerciseIdOf(id) } : { exerciseId: exerciseIdOf(id), reps };

describe('template fields', () => {
  it('declares frozen fields of each kind', () => {
    expect(ROUNDS).toEqual({
      kind: 'wholeNumber',
      key: 'rounds',
      label: 'Rounds',
      defaultValue: 8,
      minimum: 1,
    });
    expect(BACK.kind).toBe('toggle');
    expect(Object.isFrozen(WORK)).toBe(true);
  });
});

describe('readWholeNumber', () => {
  it('reads a whole number at or above the minimum', () => {
    expect(unwrap(readWholeNumber(ROUNDS, { rounds: 1 }))).toBe(1);
  });

  it.each([0, 2.5, Number.NaN])('rejects %p with routines.templateWholeNumberRequired', (value) => {
    expect(unwrapErr(readWholeNumber(ROUNDS, { rounds: value }))).toMatchObject({
      code: 'routines.templateWholeNumberRequired',
      field: 'rounds',
      details: { minimum: 1 },
    });
  });

  it('reports a missing or mistyped value with routines.templateValueMissing', () => {
    expect(unwrapErr(readWholeNumber(ROUNDS, {})).code).toBe('routines.templateValueMissing');
    expect(unwrapErr(readWholeNumber(ROUNDS, { rounds: true })).code).toBe(
      'routines.templateValueMissing',
    );
  });
});

describe('readDuration', () => {
  it('reads a duration above zero', () => {
    expect(unwrap(readDuration(WORK, { work: durationConstant(5) }))).toEqual(durationConstant(5));
  });

  it('rejects a zero duration with routines.templateDurationRequired', () => {
    expect(unwrapErr(readDuration(WORK, { work: ZERO_DURATION }))).toMatchObject({
      code: 'routines.templateDurationRequired',
      field: 'work',
    });
  });

  it('reports a missing or mistyped value with routines.templateValueMissing', () => {
    expect(unwrapErr(readDuration(WORK, {})).code).toBe('routines.templateValueMissing');
    expect(unwrapErr(readDuration(WORK, { work: 20 })).code).toBe('routines.templateValueMissing');
    expect(unwrapErr(readDuration(WORK, { work: [] })).code).toBe('routines.templateValueMissing');
  });
});

describe('readToggle', () => {
  it('reads a boolean', () => {
    expect(unwrap(readToggle(BACK, { back: true }))).toBe(true);
  });

  it('reports a missing or mistyped value with routines.templateValueMissing', () => {
    expect(unwrapErr(readToggle(BACK, { back: 1 })).code).toBe('routines.templateValueMissing');
  });
});

describe('readExercises', () => {
  it('reads the chosen exercises with their reps targets', () => {
    expect(unwrap(readExercises(EXERCISES, { exercises: [slot('a', 12), slot('b')] }))).toEqual([
      slot('a', 12),
      slot('b'),
    ]);
  });

  it('rejects fewer exercises than the minimum with routines.templateTooFewExercises', () => {
    expect(unwrapErr(readExercises(ONE_EXERCISE, { exercise: [] }))).toMatchObject({
      code: 'routines.templateTooFewExercises',
      field: 'exercise',
      details: { minimum: 1 },
    });
  });

  it('rejects more exercises than the maximum with routines.templateTooManyExercises', () => {
    expect(
      unwrapErr(readExercises(ONE_EXERCISE, { exercise: [slot('a'), slot('b')] })),
    ).toMatchObject({
      code: 'routines.templateTooManyExercises',
      details: { maximum: 1 },
    });
  });

  it.each([0, 1.5])('rejects a reps target of %p with routines.templateRepsInvalid', (reps) => {
    expect(unwrapErr(readExercises(EXERCISES, { exercises: [slot('a', reps)] }))).toMatchObject({
      code: 'routines.templateRepsInvalid',
      field: 'exercises',
    });
  });

  it('rejects the list when any one reps target is invalid', () => {
    expect(
      unwrapErr(readExercises(EXERCISES, { exercises: [slot('a', 12), slot('b', 0)] })).code,
    ).toBe('routines.templateRepsInvalid');
  });

  it('ignores reps targets when the field has none', () => {
    expect(unwrap(readExercises(ONE_EXERCISE, { exercise: [slot('a', 0)] }))).toEqual([
      slot('a', 0),
    ]);
  });

  it('reports a missing or mistyped value with routines.templateValueMissing', () => {
    expect(unwrapErr(readExercises(EXERCISES, {})).code).toBe('routines.templateValueMissing');
    expect(unwrapErr(readExercises(EXERCISES, { exercises: 3 })).code).toBe(
      'routines.templateValueMissing',
    );
  });
});

describe('allValid and parametersError', () => {
  it('narrows a tuple of readings when every one succeeded', () => {
    const readings = [
      readWholeNumber(ROUNDS, { rounds: 3 }),
      readToggle(BACK, { back: false }),
    ] as const;

    expect(allValid(readings)).toBe(true);
  });

  it('collects every issue of the failed readings into routines.invalidTemplateParameters', () => {
    const readings = [
      readWholeNumber(ROUNDS, { rounds: 0 }),
      readToggle(BACK, { back: true }),
      readDuration(WORK, {}),
    ] as const;

    const error = parametersError(readings, [templateIssue('routines.templateSameEnds', 'to')]);

    expect(allValid(readings)).toBe(false);
    expect(error.code).toBe('routines.invalidTemplateParameters');
    expect(error.message).toMatch(/\S/);
    expect(error.issues.map(({ code, field }) => [code, field])).toEqual([
      ['routines.templateWholeNumberRequired', 'rounds'],
      ['routines.templateValueMissing', 'work'],
      ['routines.templateSameEnds', 'to'],
    ]);
    error.issues.forEach(({ message }) => expect(message).toMatch(/\S/));
  });
});
