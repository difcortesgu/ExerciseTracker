import {
  formatClock,
  formatDecimal,
  formatDurationProse,
  parseClock,
  parseDecimal,
  parseWholeNumber,
} from './number-formats';

describe('number formats (shared/ui, S2-15, A6)', () => {
  describe('parseClock — durations typed as minutes:seconds or seconds', () => {
    it.each([
      ['1:30', 90],
      ['90', 90],
      ['0:45', 45],
      ['0:05', 5],
      ['12:00', 720],
      ['1:02:03', 3723],
      [' 1:30 ', 90],
      ['0', 0],
    ])('reads %p as %p seconds', (text, seconds) => {
      expect(parseClock(text)).toEqual({ kind: 'value', value: seconds });
    });

    it.each(['1:75', 'abc', '1:3', '1::30', ':30', '1:30:', '-5', '1.5', '1:60', '1:00:60'])(
      'rejects %p',
      (text) => {
        expect(parseClock(text)).toEqual({ kind: 'invalid' });
      },
    );

    it('reads an empty field as "no value"', () => {
      expect(parseClock('  ')).toEqual({ kind: 'empty' });
    });
  });

  describe('formatClock — m:ss, h:mm:ss from an hour', () => {
    it.each([
      [0, '0:00'],
      [5, '0:05'],
      [45, '0:45'],
      [90, '1:30'],
      [720, '12:00'],
      [3600, '1:00:00'],
      [3723, '1:02:03'],
      [89.6, '1:30'],
    ])('shows %p seconds as %p', (seconds, text) => {
      expect(formatClock(seconds)).toBe(text);
    });

    it('round-trips with parseClock', () => {
      expect(parseClock(formatClock(3723))).toEqual({ kind: 'value', value: 3723 });
    });
  });

  describe('formatDurationProse — "1 min 30 s"', () => {
    it.each([
      [0, '0 s'],
      [40, '40 s'],
      [60, '1 min'],
      [90, '1 min 30 s'],
      [468, '7 min 48 s'],
      [3600, '1 h'],
      [3725, '1 h 2 min 5 s'],
      [230.4, '3 min 50 s'],
    ])('says %p seconds as %p', (seconds, text) => {
      expect(formatDurationProse(seconds)).toBe(text);
    });
  });

  describe('parseDecimal — "." or "," as the decimal separator', () => {
    it.each([
      ['60', 60],
      ['62.5', 62.5],
      ['62,5', 62.5],
      ['0.25', 0.25],
      [' 135 ', 135],
      ['.5', 0.5],
      ['5.', 5],
    ])('reads %p as %p', (text, value) => {
      expect(parseDecimal(text)).toEqual({ kind: 'value', value });
    });

    it.each(['abc', '1.2.3', '1,2,3', '-3', '1e3', '.', '1 000'])('rejects %p', (text) => {
      expect(parseDecimal(text)).toEqual({ kind: 'invalid' });
    });

    it('reads an empty field as "no value"', () => {
      expect(parseDecimal('')).toEqual({ kind: 'empty' });
    });
  });

  describe('formatDecimal — at most 2 decimals, no trailing zeros (A6)', () => {
    it.each([
      [60, '60'],
      [62.5, '62.5'],
      [61.23456, '61.23'],
      [134.99999999, '135'],
      [0.1 + 0.2, '0.3'],
      [1.005, '1.01'],
      [0, '0'],
      [0.0000001, '0'],
      [2.0000004e-7, '0'],
    ])('shows %p as %p', (value, text) => {
      expect(formatDecimal(value)).toBe(text);
    });
  });

  describe('parseWholeNumber — digits only', () => {
    it.each([
      ['12', 12],
      ['007', 7],
      ['0', 0],
    ])('reads %p as %p', (text, value) => {
      expect(parseWholeNumber(text)).toEqual({ kind: 'value', value });
    });

    it('reads an empty field as "no value" (e.g. reps "until done")', () => {
      expect(parseWholeNumber('')).toEqual({ kind: 'empty' });
    });

    it.each(['1.5', '-1', 'x'])('rejects %p', (text) => {
      expect(parseWholeNumber(text)).toEqual({ kind: 'invalid' });
    });
  });
});
