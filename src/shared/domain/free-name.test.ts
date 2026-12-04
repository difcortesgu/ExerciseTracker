import * as fc from 'fast-check';

import { characterCount } from './display-text';
import { firstFreeName } from './free-name';

const COPY_SUFFIX = (attempt: number): string => (attempt < 2 ? ' (copy)' : ` (copy ${attempt})`);

const takenAmong =
  (...names: readonly string[]) =>
  (candidate: string): boolean =>
    names.includes(candidate);

describe('firstFreeName (shared "(copy)" / "(custom n)" rule, T6)', () => {
  it('appends the first suffix when that name is free', () => {
    expect(
      firstFreeName('Demo', { maxLength: 80, suffixFor: COPY_SUFFIX, isTaken: takenAmong() }),
    ).toBe('Demo (copy)');
  });

  it('tries attempts 1, 2, 3, … and returns the first one that is not taken', () => {
    const isTaken = takenAmong('Demo (copy)', 'Demo (copy 2)');

    expect(firstFreeName('Demo', { maxLength: 80, suffixFor: COPY_SUFFIX, isTaken })).toBe(
      'Demo (copy 3)',
    );
  });

  it('shortens the base by characters so base + suffix fits the maximum', () => {
    const name = firstFreeName('💪'.repeat(20), {
      maxLength: 10,
      suffixFor: () => ' (x)',
      isTaken: takenAmong(),
    });

    expect(name).toBe(`${'💪'.repeat(6)} (x)`);
    expect(characterCount(name)).toBe(10);
  });

  it('never leaves a trailing space of the shortened base before the suffix', () => {
    expect(
      firstFreeName('aaaa bbbb', { maxLength: 9, suffixFor: () => ' (x)', isTaken: takenAmong() }),
    ).toBe('aaaa (x)');
  });

  it('shortens again for a longer later suffix', () => {
    const isTaken = takenAmong('aaaaaa (copy)');

    expect(firstFreeName('aaaaaaaaaa', { maxLength: 13, suffixFor: COPY_SUFFIX, isTaken })).toBe(
      'aaaa (copy 2)',
    );
  });

  it('never returns a taken name and always stays within the maximum', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 90, unit: 'grapheme' }),
        fc.array(fc.nat({ max: 6 }), { maxLength: 6 }),
        (base, numbers) => {
          const taken = new Set(numbers.map((number) => `${base} (copy ${number})`));
          const isTaken = (candidate: string) => taken.has(candidate);

          const name = firstFreeName(base, { maxLength: 80, suffixFor: COPY_SUFFIX, isTaken });

          expect(taken.has(name)).toBe(false);
          expect(characterCount(name)).toBeLessThanOrEqual(80);
        },
      ),
    );
  });
});
