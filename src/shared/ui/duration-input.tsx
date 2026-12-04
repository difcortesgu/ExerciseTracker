import type { ReactElement } from 'react';

import { formatClock, parseClock } from './number-formats';
import { TextField } from './text-field';
import { useNumericText } from './use-numeric-text';

export const DURATION_FORMAT_ERROR = 'Enter minutes:seconds';

export interface DurationInputProps {
  /** Accessibility name chosen by the caller, e.g. "Work duration, set 1". */
  readonly label: string;
  /** Whole seconds; `null` = no value. */
  readonly seconds: number | null;
  /** Typed seconds, or `null` when cleared; not called for text that is not a duration. */
  readonly onChange: (seconds: number | null) => void;
  /** A message from the caller (e.g. the domain's), shown when the text itself is valid. */
  readonly error?: string;
  readonly placeholder?: string;
  /** What an empty field stands for when the model always has a number (e.g. 0 rounds). */
  readonly emptyValue?: number;
}

/**
 * Duration field (S2-15): typed as `m:ss` (`1:30`, `0:45`) or seconds (`90`), shown as `m:ss`. The
 * domain still validates the value (e.g. a rest above zero).
 */
export function DurationInput({
  label,
  seconds,
  onChange,
  error,
  placeholder,
  emptyValue,
}: DurationInputProps): ReactElement {
  const field = useNumericText({
    value: seconds,
    format: formatClock,
    parse: parseClock,
    onChange,
    ...(emptyValue === undefined ? {} : { emptyValue }),
  });
  const shownError = field.isInvalid ? DURATION_FORMAT_ERROR : error;

  return (
    <TextField
      label={label}
      value={field.text}
      onChangeText={field.onChangeText}
      keyboardType="numbers-and-punctuation"
      {...(shownError === undefined ? {} : { error: shownError })}
      {...(placeholder === undefined ? {} : { placeholder })}
    />
  );
}
