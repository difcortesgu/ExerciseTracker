import { useCallback, useMemo, useState } from 'react';

import { distanceDisplayUnit, distanceInputUnits, type UnitPreferences } from '@modules/settings';
import { createDistance, distanceIn, type DistanceUnit } from '@shared/domain/distance';
import type { Result } from '@shared/domain/result';
import { createWeight, weightIn } from '@shared/domain/weight';

import {
  EMPTY_SET_LOG_VALUES,
  type InvalidSetLogError,
  type LoggedField,
  type SetLogIssue,
  type SetLogValues,
} from '../domain/set-log';
import { MAX_LOGGED_REPS, RPE_MAX, RPE_MIN } from '../domain/workout-constants';

import type { SetLogFormValues, SetLogFormView } from './set-log-fields';

type FieldErrors = Readonly<Partial<Record<LoggedField, string>>>;

const INVALID_AMOUNT = 'Enter a number of 0 or more.';
const NOT_SAVED = 'This set could not be saved.';

/** The domain's reasons in words; the numbers come from the domain's named limits. */
function issueMessage({ field, reason }: SetLogIssue): string {
  switch (reason) {
    case 'notWholeNumber':
      return 'Enter a whole number.';
    case 'outOfRange':
      return field === 'rpe'
        ? `Enter an RPE between ${RPE_MIN} and ${RPE_MAX}.`
        : `Enter reps between 0 and ${MAX_LOGGED_REPS}.`;
    case 'notOnScale':
      return 'Use half-point steps for RPE.';
    case 'notLogged':
      return 'This exercise does not track this value.';
  }
}

/** Why a save failed: invalid values (shown per field) or anything else (one general message). */
export type SetLogSaveError = InvalidSetLogError | { readonly code: string };

const isInvalidSetLog = (error: SetLogSaveError): error is InvalidSetLogError =>
  error.code === 'workout.invalidSetLog';

export type SetLogSaveOutcome = Result<unknown, SetLogSaveError>;

/**
 * What the form edits, independent of where the set lives (player, summary or a saved session):
 * the fields to ask for and the values to start from (`null` = none yet).
 */
export interface SetLogFormOptions {
  readonly fields: readonly LoggedField[];
  readonly values: SetLogValues | null;
  readonly units: UnitPreferences;
  /** Stores the values (e.g. `WorkoutSession.logSet`, `UpdateSetLog`); may be asynchronous. */
  readonly onSave: (values: SetLogValues) => SetLogSaveOutcome | Promise<SetLogSaveOutcome>;
  /** Called after the values were stored. */
  readonly onSaved: () => void;
}

export interface SetLogForm {
  readonly view: SetLogFormView;
  readonly save: () => void;
  /** A failure that belongs to no field, e.g. the set no longer exists. */
  readonly failure: string | null;
  /** Something was edited and not stored yet (for a leave guard). */
  readonly changed: boolean;
}

function initialValues(source: SetLogValues | null, units: UnitPreferences) {
  const logged = source ?? EMPTY_SET_LOG_VALUES;
  const distance = logged?.distance ?? null;
  const weight = logged?.weight ?? null;
  const system = units.distance;
  const distanceUnit: DistanceUnit =
    distance === null
      ? (distanceInputUnits(system)[0] ?? 'm')
      : distanceDisplayUnit(distance, system);
  const values: SetLogFormValues = {
    reps: logged?.reps ?? null,
    weight: weight === null ? null : weightIn(weight, units.weight),
    distance: distance === null ? null : distanceIn(distance, distanceUnit),
    rpe: logged?.rpe ?? null,
  };
  return { values, distanceUnit };
}

/**
 * View model of one set's fields (log sheet and summary editor, S3-19, S3-20): values in the
 * preferred units, converted to canonical units only on save; the domain's `logSet` validates and
 * its issues are shown next to their fields (no validation rule lives here).
 */
export function useSetLogForm({
  fields,
  values: startValues,
  units,
  onSave,
  onSaved,
}: SetLogFormOptions): SetLogForm {
  const initial = useMemo(() => initialValues(startValues, units), [startValues, units]);
  const [values, setValues] = useState<SetLogFormValues>(initial.values);
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(initial.distanceUnit);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  const change = useCallback(
    <K extends keyof SetLogFormValues>(field: K, value: SetLogFormValues[K]) => {
      setValues((current) => ({ ...current, [field]: value }));
      setErrors(({ [field]: _cleared, ...rest }) => rest);
    },
    [],
  );

  const save = useCallback(async () => {
    const weight = values.weight === null ? null : createWeight(values.weight, units.weight);
    const distance =
      values.distance === null ? null : createDistance(values.distance, distanceUnit);
    if ((weight !== null && !weight.ok) || (distance !== null && !distance.ok)) {
      setErrors({
        ...(weight !== null && !weight.ok ? { weight: INVALID_AMOUNT } : {}),
        ...(distance !== null && !distance.ok ? { distance: INVALID_AMOUNT } : {}),
      });
      return;
    }
    const outcome = await onSave({
      reps: values.reps,
      weight: weight?.ok ? weight.value : null,
      distance: distance?.ok ? distance.value : null,
      rpe: values.rpe,
    });
    if (outcome.ok) {
      setErrors({});
      setFailure(null);
      onSaved();
    } else if (isInvalidSetLog(outcome.error)) {
      setFailure(null);
      setErrors(
        Object.fromEntries(outcome.error.issues.map((issue) => [issue.field, issueMessage(issue)])),
      );
    } else {
      setFailure(NOT_SAVED);
    }
  }, [values, distanceUnit, units.weight, onSave, onSaved]);

  const view: SetLogFormView = {
    fields,
    values,
    weightUnit: units.weight,
    distanceUnit,
    distanceUnits: distanceInputUnits(units.distance),
    errors,
    onRepsChange: (value) => change('reps', value),
    onWeightChange: (value) => change('weight', value),
    onDistanceChange: (value, unit) => {
      setDistanceUnit(unit as DistanceUnit);
      change('distance', value);
    },
    onRpeChange: (value) => change('rpe', value),
  };
  const changed =
    distanceUnit !== initial.distanceUnit ||
    (Object.keys(values) as (keyof SetLogFormValues)[]).some(
      (field) => values[field] !== initial.values[field],
    );
  return { view, save: () => void save(), failure, changed };
}
