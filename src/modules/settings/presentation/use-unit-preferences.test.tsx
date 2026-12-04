import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { createContainer } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { domainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';
import { pendingCalls } from '@test/support/exercise-screen-harness';

import { DEFAULT_UNITS, type UnitPreferences } from '../domain/unit-preferences';
import {
  GetUnitPreferencesToken,
  type GetUnitPreferences,
} from '../application/get-unit-preferences';
import type { SettingsStorageError } from '../application/unit-preferences-store';

import { useUnitPreferences } from './use-unit-preferences';

jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  // Outside a navigator in this hook test; screen tests cover the refresh on focus.
  useFocusEffect: () => undefined,
}));

function wrapperWith(getUnitPreferences: GetUnitPreferences) {
  const container = createContainer().register(GetUnitPreferencesToken, () => getUnitPreferences);
  return function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
    return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
  };
}

describe('useUnitPreferences — the preferred units for any screen (S2-14, T5)', () => {
  it('is the defaults while the preference is read', async () => {
    const { fn } = pendingCalls<[], Result<UnitPreferences, SettingsStorageError>>();

    const { result } = await renderHook(() => useUnitPreferences(), { wrapper: wrapperWith(fn) });

    expect(result.current.units).toEqual(DEFAULT_UNITS);
    expect(result.current.units).toEqual<UnitPreferences>({ weight: 'kg', distance: 'metric' });
    expect(result.current.state.status).toBe('loading');
  });

  it('is the stored preference once read', async () => {
    const stored: UnitPreferences = { weight: 'lb', distance: 'imperial' };

    const { result } = await renderHook(() => useUnitPreferences(), {
      wrapper: wrapperWith(() => Promise.resolve(ok(stored))),
    });

    await waitFor(() => expect(result.current.units).toEqual(stored));
  });

  it('falls back to the defaults for display when reading failed', async () => {
    const failed = err(domainError('settings.storageFailed', 'busy'));

    const { result } = await renderHook(() => useUnitPreferences(), {
      wrapper: wrapperWith(() => Promise.resolve(failed)),
    });

    await waitFor(() => expect(result.current.state.status).toBe('failed'));
    expect(result.current.units).toEqual(DEFAULT_UNITS);
    expect(result.current.units).toEqual<UnitPreferences>({ weight: 'kg', distance: 'metric' });
  });
});
