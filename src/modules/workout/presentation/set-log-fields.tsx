import type { ReactElement } from 'react';
import { View } from 'react-native';

import { DistanceInput, WeightInput, WholeNumberInput, useTheme } from '@shared/ui';

import type { LoggedField } from '../domain/set-log';

import { RpeChips } from './rpe-chips';

/** Values in the user's preferred units, as typed; conversion to canonical happens in the view model. */
export interface SetLogFormValues {
  readonly reps: number | null;
  readonly weight: number | null;
  readonly distance: number | null;
  readonly rpe: number | null;
}

/** Plain view props of the set log form: what to show, in which unit, and who to tell (S3-19, S3-20). */
export interface SetLogFormView {
  /** Only the fields the exercise tracks (plus RPE), from the snapshot's `SetLogEntry.fields`. */
  readonly fields: readonly LoggedField[];
  readonly values: SetLogFormValues;
  readonly weightUnit: string;
  readonly distanceUnit: string;
  readonly distanceUnits: readonly string[];
  /** The domain's messages per field. */
  readonly errors: Readonly<Partial<Record<LoggedField, string>>>;
  readonly onRepsChange: (value: number | null) => void;
  readonly onWeightChange: (value: number | null) => void;
  readonly onDistanceChange: (value: number | null, unit: string) => void;
  readonly onRpeChange: (value: number | null) => void;
}

/** The fields of one set log, shared by the log sheet and the summary editor (DRY, S3-19/20). */
export function SetLogFields({ form }: { readonly form: SetLogFormView }): ReactElement {
  const { spacing } = useTheme();
  const { fields, values, errors } = form;
  const has = (field: LoggedField) => fields.includes(field);
  return (
    <View style={{ gap: spacing.medium }}>
      {has('reps') ? (
        <WholeNumberInput
          label="Reps"
          value={values.reps}
          onChange={form.onRepsChange}
          {...(errors.reps === undefined ? {} : { error: errors.reps })}
        />
      ) : null}
      {has('weight') ? (
        <WeightInput
          label="Weight"
          unit={form.weightUnit}
          value={values.weight}
          onChange={form.onWeightChange}
          {...(errors.weight === undefined ? {} : { error: errors.weight })}
        />
      ) : null}
      {has('distance') ? (
        <DistanceInput
          label="Distance"
          units={form.distanceUnits}
          unit={form.distanceUnit}
          value={values.distance}
          onChange={form.onDistanceChange}
          {...(errors.distance === undefined ? {} : { error: errors.distance })}
        />
      ) : null}
      {has('rpe') ? <RpeChips value={values.rpe} onChange={form.onRpeChange} /> : null}
    </View>
  );
}
