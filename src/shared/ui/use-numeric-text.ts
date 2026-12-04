import { useState } from 'react';

import type { ParsedNumber } from './number-formats';

/** Values closer than this are the same number (display rounding, unit conversions). */
const SAME_NUMBER_TOLERANCE = 1e-6;

const sameNumber = (first: number | null, second: number | null): boolean =>
  first === null || second === null
    ? first === second
    : Math.abs(first - second) <= SAME_NUMBER_TOLERANCE * Math.max(1, Math.abs(first));

function meaningOf(parsed: ParsedNumber, emptyValue: number | null): number | null | undefined {
  switch (parsed.kind) {
    case 'empty':
      return emptyValue;
    case 'value':
      return parsed.value;
    case 'invalid':
      return undefined;
  }
}

export interface NumericTextOptions {
  readonly value: number | null;
  readonly format: (value: number) => string;
  readonly parse: (text: string) => ParsedNumber;
  /** Called with the typed number, or `null` for an empty field; never for invalid text. */
  readonly onChange: (value: number | null) => void;
  /** Turns typed text into what the field accepts (e.g. digits only). */
  readonly sanitise?: (text: string) => string;
  /** What an empty field stands for when the model always has a number (default: no value). */
  readonly emptyValue?: number;
}

export interface NumericText {
  readonly text: string;
  readonly isInvalid: boolean;
  readonly onChangeText: (text: string) => void;
}

/**
 * Keeps a numeric field's text and its number in step. The typed text stays as typed while it
 * means the current value ("1:30", "62,5", "5."), invalid text stays visible with an error, and a
 * value changed elsewhere (a default, another unit) replaces the text.
 */
export function useNumericText({
  value,
  format,
  parse,
  onChange,
  sanitise = (text) => text,
  emptyValue,
}: NumericTextOptions): NumericText {
  const empty = emptyValue ?? null;
  const [typed, setTyped] = useState<string>(() => (value === null ? '' : format(value)));
  const meaning = meaningOf(parse(typed), empty);
  const isInvalid = meaning === undefined;
  const text =
    isInvalid || sameNumber(meaning, value) ? typed : value === null ? '' : format(value);

  const onChangeText = (raw: string) => {
    const next = sanitise(raw);
    setTyped(next);
    const nextMeaning = meaningOf(parse(next), empty);
    if (nextMeaning !== undefined) {
      onChange(nextMeaning);
    }
  };

  return { text, isInvalid, onChangeText };
}
