import { parseSessionId } from '@shared/domain/ids';
import { createWeight } from '@shared/domain/weight';

import {
  decodeEach,
  decodeFiniteNumber,
  decodeId,
  decodeList,
  decodeOptional,
  decodeRecord,
  decodeText,
  decodeValue,
} from './stored-decoding';

const kilograms = (value: number) => createWeight(value, 'kg');

describe('stored-value decoders (S2-10, shared since S4-07)', () => {
  it('decodes a record and rejects anything else', () => {
    expect(decodeRecord({ a: 1 }, 'row')).toEqual({ ok: true, value: { a: 1 } });
    expect(decodeRecord([1], 'row')).toEqual({ ok: false, error: 'row is not an object' });
    expect(decodeRecord(null, 'row')).toEqual({ ok: false, error: 'row is not an object' });
  });

  it('decodes text, finite numbers and lists', () => {
    expect(decodeText('x', 'name')).toEqual({ ok: true, value: 'x' });
    expect(decodeText(1, 'name')).toEqual({ ok: false, error: 'name is not text' });
    expect(decodeFiniteNumber(2, 'reps')).toEqual({ ok: true, value: 2 });
    expect(decodeFiniteNumber(Number.NaN, 'reps')).toEqual({
      ok: false,
      error: 'reps is not a number',
    });
    expect(decodeList([1], 'rounds')).toEqual({ ok: true, value: [1] });
    expect(decodeList('x', 'rounds')).toEqual({ ok: false, error: 'rounds is not a list' });
  });

  it('decodes every item or reports the first failure', () => {
    expect(decodeEach(['a', 'b'], (item) => decodeText(item, 'item'))).toEqual({
      ok: true,
      value: ['a', 'b'],
    });
    expect(decodeEach(['a', 1, 2], (item) => decodeText(item, 'item'))).toEqual({
      ok: false,
      error: 'item is not text',
    });
  });

  it('decodes branded ids and value objects through their factories', () => {
    expect(decodeId('s-1', parseSessionId, 'id')).toEqual({ ok: true, value: 's-1' });
    expect(decodeId(' ', parseSessionId, 'id')).toEqual({ ok: false, error: 'id is blank' });
    expect(decodeId(3, parseSessionId, 'id')).toEqual({ ok: false, error: 'id is not text' });
    expect(decodeValue(60, kilograms, 'weight').ok).toBe(true);
    expect(decodeValue(-1, kilograms, 'weight')).toEqual({
      ok: false,
      error: 'weight is out of range',
    });
    expect(decodeValue('60', kilograms, 'weight')).toEqual({
      ok: false,
      error: 'weight is not a number',
    });
  });

  it('decodes an optional field only when present', () => {
    const text = (raw: unknown) => decodeText(raw, 'note');

    expect(decodeOptional({}, 'note', text)).toEqual({ ok: true, value: undefined });
    expect(decodeOptional({ note: 'hi' }, 'note', text)).toEqual({ ok: true, value: 'hi' });
  });
});
