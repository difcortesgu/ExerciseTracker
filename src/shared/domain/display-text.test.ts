import { characterCount, normaliseDisplayText } from './display-text';

/**
 * Moved from `exercises/domain/comparison-key.test.ts` (Sprint 2, T6): the same examples also pin
 * the converter's copy of the rule (`tooling/exercise-db/text.test.ts`).
 */
describe('normaliseDisplayText', () => {
  it('trims and collapses inner runs of whitespace to one space', () => {
    expect(normaliseDisplayText('  Barbell \t  squat\n')).toBe('Barbell squat');
  });

  it('keeps case and accents (it is the text shown to the user)', () => {
    expect(normaliseDisplayText('Préss Fráncés')).toBe('Préss Fráncés');
  });

  it('turns whitespace-only text into the empty string', () => {
    expect(normaliseDisplayText(' \t\n ')).toBe('');
  });
});

describe('characterCount', () => {
  it('counts characters (code points), not UTF-16 units', () => {
    expect(characterCount('Squat')).toBe(5);
    expect(characterCount('💪💪')).toBe(2);
    expect(characterCount('')).toBe(0);
  });
});
