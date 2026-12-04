import type { ReactElement } from 'react';

import { formatDecimal, parseDecimal } from './number-formats';
import { TextField } from './text-field';
import { useNumericText } from './use-numeric-text';

export const DECIMAL_FORMAT_ERROR = 'Enter a number';

export interface DecimalFieldProps {
  readonly label: string;
  /** Shown after the field and read as part of its name. */
  readonly unit: string;
  /** In `unit`; `null` = no value. */
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  readonly error?: string;
}

/** A decimal typed with `.` or `,` in a given unit, shown with at most 2 decimals (A6). */
export function DecimalField({
  label,
  unit,
  value,
  onChange,
  error,
}: DecimalFieldProps): ReactElement {
  const field = useNumericText({ value, format: formatDecimal, parse: parseDecimal, onChange });
  const shownError = field.isInvalid ? DECIMAL_FORMAT_ERROR : error;

  return (
    <TextField
      label={label}
      suffix={unit}
      value={field.text}
      onChangeText={field.onChangeText}
      keyboardType="decimal-pad"
      {...(shownError === undefined ? {} : { error: shownError })}
    />
  );
}
