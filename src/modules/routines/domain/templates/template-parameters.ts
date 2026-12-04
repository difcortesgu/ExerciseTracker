import { domainError } from '@shared/domain/domain-error';
import { isDuration, isPositiveDuration, type Duration } from '@shared/domain/duration';
import { err, ok, type Result } from '@shared/domain/result';

import type {
  TemplateExerciseSlot,
  TemplateField,
  TemplateIssue,
  TemplateIssueCode,
  TemplateParametersError,
  TemplateValue,
  TemplateValues,
} from '../routine-templates';

/**
 * Parameter validation **by field kind, written once** (S2-08, ADR-005 §8). Each template declares
 * its fields with the constructors below (the insert form renders the same objects) and reads its
 * values with the matching `read…` function; templates only add their cross-field rules.
 */

type FieldOfKind<K extends TemplateField['kind']> = Extract<TemplateField, { kind: K }>;
export type WholeNumberField = FieldOfKind<'wholeNumber'>;
export type DurationField = FieldOfKind<'duration'>;
export type ToggleField = FieldOfKind<'toggle'>;
export type ExercisesField = FieldOfKind<'exercises'>;

export const wholeNumberField = (field: Omit<WholeNumberField, 'kind'>): WholeNumberField =>
  Object.freeze({ kind: 'wholeNumber', ...field });
export const durationField = (field: Omit<DurationField, 'kind'>): DurationField =>
  Object.freeze({ kind: 'duration', ...field });
export const toggleField = (field: Omit<ToggleField, 'kind'>): ToggleField =>
  Object.freeze({ kind: 'toggle', ...field });
export const exercisesField = (field: Omit<ExercisesField, 'kind'>): ExercisesField =>
  Object.freeze({ kind: 'exercises', ...field });

const MESSAGES: Readonly<Record<TemplateIssueCode, string>> = {
  'routines.templateValueMissing': 'Enter a value.',
  'routines.templateWholeNumberRequired': 'Enter a whole number, at least the minimum.',
  'routines.templateDurationRequired': 'Enter a duration longer than zero seconds.',
  'routines.templateTooFewExercises': 'Choose more exercises.',
  'routines.templateTooManyExercises': 'Choose fewer exercises.',
  'routines.templateRepsInvalid': 'A reps target must be a whole number, at least 1.',
  'routines.templateSameEnds': 'Start and end must be different.',
};

export function templateIssue(
  code: TemplateIssueCode,
  field: string,
  details?: Readonly<Record<string, unknown>>,
): TemplateIssue {
  return Object.freeze({ ...domainError(code, MESSAGES[code], details), field });
}

export type Reading<T> = Result<T, TemplateIssue>;

const missing = (field: TemplateField): Reading<never> =>
  err(templateIssue('routines.templateValueMissing', field.key));

const isWholeNumberFrom = (minimum: number, value: number): boolean =>
  Number.isInteger(value) && value >= minimum;

const MINIMUM_REPS = 1;

export function readWholeNumber(field: WholeNumberField, values: TemplateValues): Reading<number> {
  const value = values[field.key];
  if (typeof value !== 'number') return missing(field);
  return isWholeNumberFrom(field.minimum, value)
    ? ok(value)
    : err(
        templateIssue('routines.templateWholeNumberRequired', field.key, {
          minimum: field.minimum,
        }),
      );
}

export function readDuration(field: DurationField, values: TemplateValues): Reading<Duration> {
  const value = values[field.key];
  if (!isDuration(value)) return missing(field);
  return isPositiveDuration(value)
    ? ok(value)
    : err(templateIssue('routines.templateDurationRequired', field.key));
}

export function readToggle(field: ToggleField, values: TemplateValues): Reading<boolean> {
  const value = values[field.key];
  return typeof value === 'boolean' ? ok(value) : missing(field);
}

const isSlotList = (value: TemplateValue | undefined): value is readonly TemplateExerciseSlot[] =>
  typeof value === 'object' && !isDuration(value);

function countIssue(field: ExercisesField, count: number): TemplateIssue | null {
  if (count < field.minimum) {
    return templateIssue('routines.templateTooFewExercises', field.key, { minimum: field.minimum });
  }
  if (field.maximum !== null && count > field.maximum) {
    return templateIssue('routines.templateTooManyExercises', field.key, {
      maximum: field.maximum,
    });
  }
  return null;
}

const hasInvalidReps = (field: ExercisesField, slots: readonly TemplateExerciseSlot[]): boolean =>
  field.withRepsTarget &&
  slots.some(({ reps }) => reps !== undefined && !isWholeNumberFrom(MINIMUM_REPS, reps));

export function readExercises(
  field: ExercisesField,
  values: TemplateValues,
): Reading<readonly TemplateExerciseSlot[]> {
  const value = values[field.key];
  if (!isSlotList(value)) return missing(field);
  const issue = countIssue(field, value.length);
  if (issue !== null) return err(issue);
  return hasInvalidReps(field, value)
    ? err(templateIssue('routines.templateRepsInvalid', field.key))
    : ok(value);
}

type ValidReadings<T extends readonly Reading<unknown>[]> = {
  readonly [K in keyof T]: Extract<T[K], { readonly ok: true }>;
};

/** Narrows a tuple of readings to successes, so a template can use every value at once. */
export function allValid<T extends readonly Reading<unknown>[]>(
  readings: T,
): readings is T & ValidReadings<T> {
  return readings.every((reading) => reading.ok);
}

/** Every issue of the failed readings plus a template's cross-field issues, reported at once. */
export function parametersError(
  readings: readonly Reading<unknown>[],
  crossFieldIssues: readonly TemplateIssue[] = [],
): TemplateParametersError {
  const issues = [
    ...readings.flatMap((reading) => (reading.ok ? [] : [reading.error])),
    ...crossFieldIssues,
  ];
  return Object.freeze({
    ...domainError('routines.invalidTemplateParameters', 'Some template settings need fixing.'),
    issues: Object.freeze(issues),
  });
}
