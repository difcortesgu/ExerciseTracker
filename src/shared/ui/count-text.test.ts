import { countText } from './count-text';

describe('countText (display of counted things, Sprint 2 design review)', () => {
  it('uses the singular for exactly one', () => {
    expect(countText(1, 'problem')).toBe('1 problem');
  });

  it.each([0, 2, 11])('appends "s" for %i', (count) => {
    expect(countText(count, 'round')).toBe(`${count} rounds`);
  });

  it('uses an irregular plural form when given', () => {
    expect(countText(2, 'child', 'children')).toBe('2 children');
    expect(countText(1, 'child', 'children')).toBe('1 child');
  });
});
