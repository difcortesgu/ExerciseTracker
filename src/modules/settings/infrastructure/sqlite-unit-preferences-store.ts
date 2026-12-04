import { eq } from 'drizzle-orm';

import { andThen, err, ok, type Result } from '@shared/domain/result';
import type { WeightUnit } from '@shared/domain/weight';
import type { SqliteDatabase } from '@shared/infrastructure/db/sqlite-database';
import { runStorageOperation } from '@shared/infrastructure/db/storage-operation';

import { settingsStorageFailed } from '../application/settings-storage-failure';
import type {
  SettingsStorageError,
  UnitPreferencesStore,
} from '../application/unit-preferences-store';
import type { DistanceSystem, UnitPreferences } from '../domain/unit-preferences';

import { settings } from './settings.schema';

/** The key of the units preference in the `settings` key-value table (ADR-005 §7). */
const UNITS_KEY = 'units';

const WEIGHT_UNITS: Readonly<Record<WeightUnit, true>> = { kg: true, lb: true };
const DISTANCE_SYSTEMS: Readonly<Record<DistanceSystem, true>> = { metric: true, imperial: true };

type Decoded<T> = Result<T, string>;
type Stored<T> = Promise<Result<T, SettingsStorageError>>;

function parseJson(text: string): Decoded<unknown> {
  try {
    return ok(JSON.parse(text));
  } catch {
    return err('the units value is not valid JSON');
  }
}

/** One of a closed set of keys, by membership in its registry (no casts). */
function decodeKey<K extends string>(
  raw: unknown,
  keys: Readonly<Record<K, true>>,
  what: string,
): Decoded<K> {
  const isKey = (text: string): text is K => Object.hasOwn(keys, text);
  if (typeof raw !== 'string') return err(`the ${what} is not text`);
  return isKey(raw) ? ok(raw) : err(`the ${what} "${raw}" is unknown`);
}

/** Data Mapper: the stored JSON value ⇄ `UnitPreferences`, validating every field. */
function decodeUnitPreferences(value: string): Decoded<UnitPreferences> {
  return andThen(parseJson(value), (raw) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
      return err('the units value is not an object');
    const record: Readonly<Record<string, unknown>> = Object.fromEntries(Object.entries(raw));
    const weight = decodeKey(record.weight, WEIGHT_UNITS, 'weight unit');
    const distance = decodeKey(record.distance, DISTANCE_SYSTEMS, 'distance system');
    if (!weight.ok) return weight;
    if (!distance.ok) return distance;
    return ok(Object.freeze({ weight: weight.value, distance: distance.value }));
  });
}

const encodeUnitPreferences = ({ weight, distance }: UnitPreferences): string =>
  JSON.stringify({ weight, distance });

/**
 * Runs one synchronous SQLite operation: a driver exception or an unreadable value becomes
 * `settings.storageFailed` with its cause; the promise never rejects (port contract, S2-14).
 */
function runStorage<T>(operation: () => Decoded<T>): Stored<T> {
  return runStorageOperation(operation, settingsStorageFailed);
}

/**
 * Adapter: `UnitPreferencesStore` on the SQLite `settings` key-value table (S2-14, ADR-005 §7),
 * key `units`, JSON value `{ "weight": "kg", "distance": "metric" }`.
 */
export class SqliteUnitPreferencesStore implements UnitPreferencesStore {
  constructor(private readonly database: SqliteDatabase) {}

  load(): Stored<UnitPreferences | null> {
    return runStorage(() => {
      const row = this.database.select().from(settings).where(eq(settings.key, UNITS_KEY)).get();
      return row === undefined ? ok(null) : decodeUnitPreferences(row.value);
    });
  }

  save(preferences: UnitPreferences): Stored<void> {
    return runStorage(() => {
      const row = { key: UNITS_KEY, value: encodeUnitPreferences(preferences) };
      this.database
        .insert(settings)
        .values(row)
        .onConflictDoUpdate({ target: settings.key, set: row })
        .run();
      return ok(undefined);
    });
  }
}
