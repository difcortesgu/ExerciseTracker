import { useDependency } from '@core/presentation';
import { useRefreshOnReturn, useResultLoader, type LoadState } from '@shared/ui';

import { DEFAULT_UNITS, type UnitPreferences } from '../domain/unit-preferences';
import { GetUnitPreferencesToken } from '../application/get-unit-preferences';
import type { SettingsStorageError } from '../application/unit-preferences-store';

export interface UnitPreferencesView {
  /** The units to show and enter values in: the stored ones, or the defaults until read (or if reading failed). */
  readonly units: UnitPreferences;
  readonly state: LoadState<UnitPreferences, SettingsStorageError>;
  readonly reload: () => void;
}

/**
 * The preferred units for any screen (S2-14, ADR-005 §7), exported for other modules: read through
 * `GetUnitPreferences`, again whenever the screen is shown again (a change in Settings shows up on
 * return). Display only: stored values never change with the preference.
 */
export function useUnitPreferences(): UnitPreferencesView {
  const getUnitPreferences = useDependency(GetUnitPreferencesToken);
  const { state, reload } = useResultLoader(getUnitPreferences);
  useRefreshOnReturn(reload);
  return { units: state.status === 'loaded' ? state.value : DEFAULT_UNITS, state, reload };
}
