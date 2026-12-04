import * as fc from 'fast-check';

import { unwrap } from '@test/support/unwrap';

import {
  addDurations,
  durationConstant,
  durationEquals,
  durationFromMilliseconds,
  durationFromSeconds,
  isDuration,
  isPositiveDuration,
  scaleDuration,
  toMilliseconds,
  toSeconds,
  ZERO_DURATION,
  type Duration,
} from './duration';
import { isOk } from './result';

const MAX_REALISTIC_SECONDS = 1e7;

const seconds = (value: number): Duration => unwrap(durationFromSeconds(value));

const anyDuration = fc
  .double({ min: 0, max: MAX_REALISTIC_SECONDS, noNaN: true })
  .map((value) => seconds(value));

const INVALID_NUMBERS = [
  -1,
  -0.001,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

describe('Duration', () => {
  describe('creation', () => {
    it.each([0, 0.5, 30, 3600])('accepts %p seconds', (value) => {
      expect(toSeconds(seconds(value))).toBe(value);
    });

    it.each(INVALID_NUMBERS)('rejects %p seconds with shared.invalidDuration', (value) => {
      expect(durationFromSeconds(value)).toEqual({
        ok: false,
        error: expect.objectContaining({
          code: 'shared.invalidDuration',
          message: expect.stringMatching(/\S/),
          details: { value },
        }),
      });
    });

    it.each(INVALID_NUMBERS)('rejects %p milliseconds with shared.invalidDuration', (value) => {
      expect(durationFromMilliseconds(value)).toEqual({
        ok: false,
        error: expect.objectContaining({ code: 'shared.invalidDuration' }),
      });
    });

    it('rejects seconds that overflow when converted to milliseconds', () => {
      expect(isOk(durationFromSeconds(Number.MAX_VALUE))).toBe(false);
    });

    it('creates frozen instances', () => {
      expect(Object.isFrozen(seconds(1))).toBe(true);
      expect(Object.isFrozen(ZERO_DURATION)).toBe(true);
    });
  });

  describe('reading', () => {
    it('reads seconds and milliseconds consistently', () => {
      const duration = unwrap(durationFromMilliseconds(1500));

      expect(toMilliseconds(duration)).toBe(1500);
      expect(toSeconds(duration)).toBe(1.5);
    });

    it('keeps seconds and milliseconds consistent for any duration', () => {
      fc.assert(
        fc.property(anyDuration, (duration) => {
          expect(toMilliseconds(duration)).toBeCloseTo(toSeconds(duration) * 1000, 6);
        }),
      );
    });
  });

  describe('addDurations', () => {
    it('returns a new duration equal to the sum', () => {
      const first = seconds(30);
      const second = seconds(15);

      const sum = addDurations(first, second);

      expect(toSeconds(sum)).toBe(45);
      expect(toSeconds(first)).toBe(30);
      expect(toSeconds(second)).toBe(15);
    });

    it('has ZERO_DURATION as its identity element', () => {
      fc.assert(
        fc.property(anyDuration, (duration) => {
          expect(durationEquals(addDurations(duration, ZERO_DURATION), duration)).toBe(true);
          expect(durationEquals(addDurations(ZERO_DURATION, duration), duration)).toBe(true);
        }),
      );
    });

    it('is associative', () => {
      fc.assert(
        fc.property(anyDuration, anyDuration, anyDuration, (a, b, c) => {
          expect(
            durationEquals(
              addDurations(addDurations(a, b), c),
              addDurations(a, addDurations(b, c)),
            ),
          ).toBe(true);
        }),
      );
    });

    it('throws a programmer error when the sum overflows', () => {
      const huge = unwrap(durationFromMilliseconds(Number.MAX_VALUE));

      expect(() => addDurations(huge, huge)).toThrow(/overflow/);
    });
  });

  describe('durationEquals', () => {
    it('compares by value regardless of the unit used to create it', () => {
      expect(durationEquals(seconds(1.5), unwrap(durationFromMilliseconds(1500)))).toBe(true);
      expect(durationEquals(seconds(1.5), seconds(1.6))).toBe(false);
    });
  });
});

describe('Duration and negative zero (S1-01)', () => {
  it('reads durationFromSeconds(-0) and durationFromMilliseconds(-0) back as 0, never -0', () => {
    for (const duration of [
      unwrap(durationFromSeconds(-0)),
      unwrap(durationFromMilliseconds(-0)),
    ]) {
      expect(Object.is(toSeconds(duration), 0)).toBe(true);
      expect(Object.is(toMilliseconds(duration), 0)).toBe(true);
    }
  });

  it('never reads back -0 for any non-negative input', () => {
    const nonNegative = fc.oneof(
      fc.constant(-0),
      fc.double({ min: 0, max: MAX_REALISTIC_SECONDS, noNaN: true }),
    );
    fc.assert(
      fc.property(nonNegative, (value) => {
        const duration = unwrap(durationFromSeconds(value));

        expect(Object.is(toSeconds(duration), -0)).toBe(false);
        expect(Object.is(toMilliseconds(duration), -0)).toBe(false);
      }),
    );
  });
});

describe('durationConstant (named constants, Sprint 2)', () => {
  it('creates a frozen duration from whole or fractional seconds', () => {
    const duration = durationConstant(30);

    expect(toSeconds(duration)).toBe(30);
    expect(toSeconds(durationConstant(0.5))).toBe(0.5);
    expect(Object.isFrozen(duration)).toBe(true);
  });

  it('equals the duration of durationFromSeconds for the same seconds', () => {
    expect(durationConstant(60)).toEqual(seconds(60));
  });

  it.each(INVALID_NUMBERS)('throws a programmer error for %p seconds', (value) => {
    expect(() => durationConstant(value)).toThrow(/constant/);
  });
});

describe('scaleDuration (Sprint 2)', () => {
  it('multiplies a duration by a non-negative factor, returning a new frozen duration', () => {
    const scaled = scaleDuration(seconds(3), 12);

    expect(toSeconds(scaled)).toBe(36);
    expect(Object.isFrozen(scaled)).toBe(true);
    expect(toSeconds(scaleDuration(seconds(3), 0))).toBe(0);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    'throws a programmer error for factor %p',
    (factor) => {
      expect(() => scaleDuration(seconds(3), factor)).toThrow(/Cannot scale a duration/);
    },
  );
});

describe('isDuration (Sprint 2 design review: no caller inspects the representation)', () => {
  it('recognises a duration from any factory', () => {
    expect(isDuration(durationConstant(20))).toBe(true);
    expect(isDuration(ZERO_DURATION)).toBe(true);
  });

  it.each<[string, unknown]>([
    ['a number of seconds', 20],
    ['a boolean', true],
    ['null', null],
    ['undefined', undefined],
    ['a list', []],
    ['a plain object', { seconds: 20 }],
    ['a negative amount', { milliseconds: -1 }],
    ['a non-finite amount', { milliseconds: Number.NaN }],
  ])('rejects %s', (_name, value) => {
    expect(isDuration(value)).toBe(false);
  });
});

describe('isPositiveDuration (Sprint 2 design review: one "longer than zero" rule)', () => {
  it('is true for any duration longer than zero, even one millisecond', () => {
    expect(isPositiveDuration(durationConstant(1))).toBe(true);
    expect(isPositiveDuration(unwrap(durationFromMilliseconds(1)))).toBe(true);
  });

  it('is false for a zero duration', () => {
    expect(isPositiveDuration(ZERO_DURATION)).toBe(false);
    expect(isPositiveDuration(durationConstant(0))).toBe(false);
  });
});
