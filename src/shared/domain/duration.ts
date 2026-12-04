import type { Brand } from './brand';
import { domainError, type DomainError } from './domain-error';
import { approximatelyEqual, isNonNegativeFinite, withoutNegativeZero } from './numbers';
import { err, ok, type Result } from './result';

/**
 * Duration value object (S0-12): immutable, canonical milliseconds at full precision, created only
 * through the factories below so seconds and milliseconds can never be mixed up.
 */
export type Duration = Brand<{ readonly milliseconds: number }, 'Duration'>;

export type InvalidDurationError = DomainError<'shared.invalidDuration'>;

const MILLISECONDS_PER_SECOND = 1000;

/**
 * Whether `value` is a valid `Duration` (also for values typed as a union, e.g. template
 * parameters), so that no caller depends on how a duration is represented.
 */
export function isDuration(value: unknown): value is Duration {
  return (
    typeof value === 'object' &&
    value !== null &&
    'milliseconds' in value &&
    typeof value.milliseconds === 'number' &&
    isNonNegativeFinite(value.milliseconds)
  );
}

function fromCanonical(
  milliseconds: number,
  enteredValue: number,
): Result<Duration, InvalidDurationError> {
  const candidate = Object.freeze({ milliseconds: withoutNegativeZero(milliseconds) });
  return isDuration(candidate)
    ? ok(candidate)
    : err(
        domainError('shared.invalidDuration', 'A duration must be a non-negative finite number.', {
          value: enteredValue,
        }),
      );
}

export function durationFromSeconds(seconds: number): Result<Duration, InvalidDurationError> {
  return fromCanonical(seconds * MILLISECONDS_PER_SECOND, seconds);
}

/**
 * A duration for a **named constant** (defaults such as `DEFAULT_REST_DURATION`), written in
 * seconds. Throws for an invalid value because a bad constant is a programmer error; user input
 * goes through {@link durationFromSeconds} and its `Result`.
 */
export function durationConstant(seconds: number): Duration {
  const result = durationFromSeconds(seconds);
  if (!result.ok) {
    throw new Error(`Invalid duration constant: ${seconds} s.`);
  }
  return result.value;
}

export function durationFromMilliseconds(
  milliseconds: number,
): Result<Duration, InvalidDurationError> {
  return fromCanonical(milliseconds, milliseconds);
}

function durationOrThrow(milliseconds: number): Duration {
  const result = durationFromMilliseconds(milliseconds);
  if (!result.ok) {
    throw new Error(`Duration overflow: ${milliseconds} ms is not a valid duration.`);
  }
  return result.value;
}

/** The identity element of {@link addDurations}. */
export const ZERO_DURATION: Duration = durationOrThrow(0);

/** Returns a new duration; overflowing past the largest finite number is a programmer error. */
export function addDurations(first: Duration, second: Duration): Duration {
  return durationOrThrow(first.milliseconds + second.milliseconds);
}

/**
 * Returns a new duration `factor` times as long (e.g. 12 reps × 3 s). A negative, non-finite or
 * overflowing factor is a programmer error.
 */
export function scaleDuration(duration: Duration, factor: number): Duration {
  const result = durationFromMilliseconds(duration.milliseconds * factor);
  if (!result.ok) {
    throw new Error(`Cannot scale a duration by ${factor}.`);
  }
  return result.value;
}

/** Longer than zero: a rest or work time that is actually played (validation, flatten, texts). */
export function isPositiveDuration(duration: Duration): boolean {
  return duration.milliseconds > 0;
}

export function toMilliseconds(duration: Duration): number {
  return duration.milliseconds;
}

export function toSeconds(duration: Duration): number {
  return duration.milliseconds / MILLISECONDS_PER_SECOND;
}

/** Value equality, tolerant of floating-point noise from unit conversions. */
export function durationEquals(first: Duration, second: Duration): boolean {
  return approximatelyEqual(first.milliseconds, second.milliseconds);
}
