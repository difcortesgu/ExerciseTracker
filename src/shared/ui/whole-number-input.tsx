import type { ReactElement } from 'react';

import { parseWholeNumber } from './number-formats';
import { TextField } from './text-field';
import { useNumericText } from './use-numeric-text';

const NON_DIGITS = /\D/g;

const digitsOnly = (text: string): string => text.replace(NON_DIGITS, '');

export interface WholeNumberInputProps {
  readonly label: string;
  /** `null` = no value (e.g. reps "until done"). */
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  /** A message from the caller (e.g. the domain's). */
  readonly error?: string;
  /** Shown while empty, e.g. "until done". */
  readonly placeholder?: string;
  /** What an empty field stands for when the model always has a number (e.g. 0 rounds). */
  readonly emptyValue?: number;
}

/** Whole-number field for rounds and reps (S2-15): digits only; empty = no value. */
export function WholeNumberInput({
  label,
  value,
  onChange,
  error,
  placeholder,
  emptyValue,
}: WholeNumberInputProps): ReactElement {
  const field = useNumericText({
    value,
    format: String,
    parse: parseWholeNumber,
    onChange,
    sanitise: digitsOnly,
    ...(emptyValue === undefined ? {} : { emptyValue }),
  });

  return (
    <TextField
      label={label}
      value={field.text}
      onChangeText={field.onChangeText}
      keyboardType="number-pad"
      {...(error === undefined ? {} : { error })}
      {...(placeholder === undefined ? {} : { placeholder })}
    />
  );
}
