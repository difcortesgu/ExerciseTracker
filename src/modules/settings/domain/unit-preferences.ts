import { distanceIn, type Distance, type DistanceUnit } from '@shared/domain/distance';
import type { WeightUnit } from '@shared/domain/weight';

/**
 * The user's preferred units (S2-14, decision Q5, ADR-005 §T5). Display and entry only: stored
 * weights and distances stay canonical (kg / m at full precision, ADR-001), so switching units
 * never changes data. The single source for every module (routines now, workout/history/stats
 * later), read through the settings public API.
 *
 * Phase 2 (core-dev, test-first), in this file:
 * - `DEFAULT_UNITS: UnitPreferences = { weight: 'kg', distance: 'metric' }`;
 * - `DISTANCE_UNITS_BY_SYSTEM` registry: metric → `['m', 'km']`, imperial → `['mi']` (input units,
 *   A6), and `distanceInputUnits(system): readonly DistanceUnit[]`;
 * - `distanceDisplayUnit(distance: Distance, system: DistanceSystem): DistanceUnit` — metric: `m`
 *   below 1 000 m, `km` from 1 000 m; imperial: `mi` (A6).
 */
export type DistanceSystem = 'metric' | 'imperial';

export interface UnitPreferences {
  readonly weight: WeightUnit;
  readonly distance: DistanceSystem;
}

/** A fresh install: kilograms and metric distances (S2-14). */
export const DEFAULT_UNITS: UnitPreferences = Object.freeze({ weight: 'kg', distance: 'metric' });

/** **Registry** of the units a distance can be entered in, per system (A6). */
export const DISTANCE_UNITS_BY_SYSTEM: Readonly<Record<DistanceSystem, readonly DistanceUnit[]>> =
  Object.freeze({
    metric: Object.freeze(['m', 'km'] as const),
    imperial: Object.freeze(['mi'] as const),
  });

/** Metric distances from this many kilometres up are shown in km (A6). */
const KILOMETRE_DISPLAY_THRESHOLD = 1;

export function distanceInputUnits(system: DistanceSystem): readonly DistanceUnit[] {
  return DISTANCE_UNITS_BY_SYSTEM[system];
}

/** The unit a distance is shown in: metric m below 1 km, km from 1 km; imperial mi (A6). */
export function distanceDisplayUnit(distance: Distance, system: DistanceSystem): DistanceUnit {
  if (system === 'imperial') return 'mi';
  return distanceIn(distance, 'km') >= KILOMETRE_DISPLAY_THRESHOLD ? 'km' : 'm';
}
