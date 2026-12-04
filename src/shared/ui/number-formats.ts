/**
 * How numbers are typed and shown in the UI (S2-15, Sprint 2 conventions, A6). Display and entry
 * only: values are stored canonically at full precision by the domain value objects, which also
 * validate them; these helpers never decide whether a value is allowed.
 */

/** What a field's text means: nothing typed, a number, or text that is not a number. */
export type ParsedNumber =
  | { readonly kind: 'empty' }
  | { readonly kind: 'value'; readonly value: number }
  | { readonly kind: 'invalid' };

const EMPTY: ParsedNumber = Object.freeze({ kind: 'empty' });
const INVALID: ParsedNumber = Object.freeze({ kind: 'invalid' });
const valueOf = (value: number): ParsedNumber => Object.freeze({ kind: 'value', value });

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
/** Weights and distances are shown with at most this many decimals (A6). */
const DISPLAY_DECIMALS = 2;
/** Significant digits kept before rounding, which drops floating-point noise (134.99999999 → 135). */
const SIGNIFICANT_DIGITS = 12;

const WHOLE_SECONDS = /^\d+$/;
const MINUTES_SECONDS = /^(\d+):([0-5]\d)$/;
const HOURS_MINUTES_SECONDS = /^(\d+):([0-5]\d):([0-5]\d)$/;
/** Digits with an optional decimal part, or a decimal part alone (`.5`), after `,` became `.`. */
const DECIMAL = /^(\d+\.?\d*|\.\d+)$/;
const DIGITS = /^\d+$/;

function parseWith(text: string, read: (trimmed: string) => number | null): ParsedNumber {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return EMPTY;
  }
  const value = read(trimmed);
  return value === null ? INVALID : valueOf(value);
}

function clockSeconds(text: string): number | null {
  if (WHOLE_SECONDS.test(text)) {
    return Number(text);
  }
  const withHours = HOURS_MINUTES_SECONDS.exec(text);
  if (withHours !== null) {
    return (
      Number(withHours[1]) * SECONDS_PER_HOUR +
      Number(withHours[2]) * SECONDS_PER_MINUTE +
      Number(withHours[3])
    );
  }
  const minutesSeconds = MINUTES_SECONDS.exec(text);
  return minutesSeconds === null
    ? null
    : Number(minutesSeconds[1]) * SECONDS_PER_MINUTE + Number(minutesSeconds[2]);
}

/** `1:30`, `90` and `0:45` → 90, 90 and 45 seconds; `h:mm:ss` from an hour. */
export function parseClock(text: string): ParsedNumber {
  return parseWith(text, clockSeconds);
}

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/** Whole seconds as `m:ss`, or `h:mm:ss` from one hour (A6). */
export function formatClock(seconds: number): string {
  const total = Math.round(seconds);
  const hours = Math.floor(total / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = total % SECONDS_PER_MINUTE;
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(rest)}`
    : `${minutes}:${twoDigits(rest)}`;
}

/** Whole seconds in prose: "40 s", "1 min 30 s", "1 h 2 min 5 s" (Sprint 2 conventions). */
export function formatDurationProse(seconds: number): string {
  const total = Math.round(seconds);
  const parts = [
    [Math.floor(total / SECONDS_PER_HOUR), 'h'],
    [Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE), 'min'],
    [total % SECONDS_PER_MINUTE, 's'],
  ] as const;
  const shown = parts.filter(([amount]) => amount > 0).map(([amount, unit]) => `${amount} ${unit}`);
  return shown.length === 0 ? '0 s' : shown.join(' ');
}

function decimalValue(text: string): number | null {
  const withPoint = text.replace(',', '.');
  return DECIMAL.test(withPoint) ? Number(withPoint) : null;
}

/** A non-negative decimal typed with `.` or `,` (S2-15). */
export function parseDecimal(text: string): ParsedNumber {
  return parseWith(text, decimalValue);
}

/** At most 2 decimals, trailing zeros dropped (A6). */
export function formatDecimal(value: number): string {
  const denoised = Number(value.toPrecision(SIGNIFICANT_DIGITS));
  const scale = 10 ** DISPLAY_DECIMALS;
  const rounded = Math.round(Number(`${denoised}e${DISPLAY_DECIMALS}`)) / scale;
  return String(Number.isFinite(rounded) ? rounded : Math.round(denoised * scale) / scale);
}

/** Digits only (rounds, reps); an empty field is "no value". */
export function parseWholeNumber(text: string): ParsedNumber {
  return parseWith(text, (trimmed) => (DIGITS.test(trimmed) ? Number(trimmed) : null));
}
