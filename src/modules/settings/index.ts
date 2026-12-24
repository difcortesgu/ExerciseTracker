/**
 * Public API of the `settings` module. Other modules, `app/` routes and the composition root
 * may import this module only through this file (enforced by eslint-plugin-boundaries).
 *
 * Rules (docs/ENGINEERING_STANDARDS.md §1.3, ADR-001):
 * - Re-exports only (`export … from`); no logic here (enforced by lint).
 * - Export use cases, DTOs, port interfaces, DI tokens and presentation screens.
 * - Never export infrastructure adapters; they are wired in `src/core/di` only.
 * Phase 2 (Sprint 2): core-dev adds domain/application exports (e.g. `DEFAULT_UNITS`,
 * `distanceDisplayUnit`, `distanceInputUnits`) in their sections; ui-dev adds presentation exports
 * (e.g. the `useUnitPreferences` hook other modules' screens use) in the presentation section.
 */

// Domain: units preference (S2-14, ADR-005 §T5)
export {
  DEFAULT_UNITS,
  distanceDisplayUnit,
  distanceInputUnits,
  type DistanceSystem,
  type UnitPreferences,
} from './domain/unit-preferences';

// Domain: lock-screen cues (S4-13b, ADR-007 §5)
export type { LockScreenCuesState } from './domain/lock-screen-cues';

// Application: port and use cases (S2-14)
export {
  UnitPreferencesStoreToken,
  type SettingsStorageError,
  type UnitPreferencesStore,
} from './application/unit-preferences-store';
export {
  GetUnitPreferencesToken,
  type GetUnitPreferences,
} from './application/get-unit-preferences';
export {
  SetUnitPreferencesToken,
  type SetUnitPreferences,
} from './application/set-unit-preferences';
// Lock-screen cues (S4-13b): workout reads the effective state at start and on return (ADR-007 §5)
export { GetLockScreenCuesToken, type GetLockScreenCues } from './application/get-lock-screen-cues';

// Presentation (the units hook is for other modules' screens, S2-14)
export { SettingsScreen } from './presentation/settings-screen';
export { useUnitPreferences, type UnitPreferencesView } from './presentation/use-unit-preferences';
