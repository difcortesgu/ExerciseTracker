import type { InvalidIdError } from '@shared/domain/id';
import { err, mapErr, ok, type Result } from '@shared/domain/result';

/**
 * Small decoders for untrusted stored values (Data Mapper support, S2-10): they validate shape and
 * values without casting and describe the first problem found. Each module's adapter turns a
 * failure into its storage error (`routines.storageFailed`, `history.storage`, the workout
 * journal's `workout.journalCorrupt`). Moved from routines to the shared kernel in S4-07 (third
 * user: rule of three).
 */
export type Decoded<T> = Result<T, string>;

export type JsonRecord = Readonly<Record<string, unknown>>;

export function decodeRecord(raw: unknown, what: string): Decoded<JsonRecord> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    ? ok(Object.fromEntries(Object.entries(raw)))
    : err(`${what} is not an object`);
}

export function decodeText(raw: unknown, what: string): Decoded<string> {
  return typeof raw === 'string' ? ok(raw) : err(`${what} is not text`);
}

export function decodeFiniteNumber(raw: unknown, what: string): Decoded<number> {
  return typeof raw === 'number' && Number.isFinite(raw) ? ok(raw) : err(`${what} is not a number`);
}

export function decodeList(raw: unknown, what: string): Decoded<readonly unknown[]> {
  return Array.isArray(raw) ? ok(raw) : err(`${what} is not a list`);
}

/** Maps every item in order (decoding or encoding); the first failure fails the whole list. */
export function decodeEach<Item, T>(
  items: readonly Item[],
  decode: (item: Item) => Decoded<T>,
): Decoded<readonly T[]> {
  const values: T[] = [];
  for (const item of items) {
    const decoded = decode(item);
    if (!decoded.ok) return decoded;
    values.push(decoded.value);
  }
  return ok(Object.freeze(values));
}

/** A branded id through its domain parse function. */
export function decodeId<T>(
  raw: unknown,
  parse: (text: string) => Result<T, InvalidIdError>,
  what: string,
): Decoded<T> {
  const text = decodeText(raw, what);
  return text.ok ? mapErr(parse(text.value), () => `${what} is blank`) : text;
}

/** A value object through its validating factory, from a stored number. */
export function decodeValue<T>(
  raw: unknown,
  create: (value: number) => Result<T, unknown>,
  what: string,
): Decoded<T> {
  const value = decodeFiniteNumber(raw, what);
  return value.ok ? mapErr(create(value.value), () => `${what} is out of range`) : value;
}

/** An optional field: absent → `undefined`; present (even `null`) → decoded. */
export function decodeOptional<T>(
  record: JsonRecord,
  key: string,
  decode: (raw: unknown) => Decoded<T>,
): Decoded<T | undefined> {
  return key in record ? decode(record[key]) : ok(undefined);
}
