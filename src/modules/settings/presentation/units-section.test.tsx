import { act, fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { domainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';
import { pendingCalls } from '@test/support/exercise-screen-harness';
import {
  renderSettings,
  settingsContainer,
  storedUnits,
} from '@test/support/settings-screen-harness';

import type { UnitPreferences } from '../domain/unit-preferences';
import type { SettingsStorageError } from '../application/unit-preferences-store';

const storageFailed = domainError('settings.storageFailed', 'SQLITE_BUSY');

describe('Settings → Units (S2-14, D5)', () => {
  it('shows the stored units, kg and metric on a fresh install', async () => {
    await renderSettings();

    expect(await screen.findByRole('header', { name: 'Units' })).toBeOnTheScreen();
    expect(await screen.findByRole('radio', { name: 'kg' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'lb' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Metric (m, km)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Imperial (mi)' })).not.toBeChecked();
  });

  it('stores lb when chosen, keeping the distance system', async () => {
    const units = storedUnits({ weight: 'kg', distance: 'metric' });
    await renderSettings(settingsContainer(units));

    await fireEvent.press(await screen.findByRole('radio', { name: 'lb' }));

    expect(units.saved).toEqual<UnitPreferences[]>([{ weight: 'lb', distance: 'metric' }]);
    await waitFor(() => expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked());
  });

  it('stores imperial distance when chosen', async () => {
    const units = storedUnits({ weight: 'lb', distance: 'metric' });
    await renderSettings(settingsContainer(units));

    await fireEvent.press(await screen.findByRole('radio', { name: 'Imperial (mi)' }));

    expect(units.saved).toEqual<UnitPreferences[]>([{ weight: 'lb', distance: 'imperial' }]);
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Imperial (mi)' })).toBeChecked());
  });

  it('shows the stored preference again after leaving and coming back', async () => {
    const units = storedUnits({ weight: 'kg', distance: 'metric' });
    await renderSettings(settingsContainer(units));
    await screen.findByRole('radio', { name: 'kg' });

    await units.setUnitPreferences({ weight: 'lb', distance: 'imperial' });
    await act(() => router.push('/elsewhere'));
    await act(() => router.back());

    await waitFor(() => expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked());
  });

  it('shows a loading state while the preference is read', async () => {
    const { fn } = pendingCalls<[], Result<UnitPreferences, SettingsStorageError>>();
    await renderSettings(settingsContainer({ getUnitPreferences: fn }));

    expect(screen.getByLabelText('Loading units')).toBeOnTheScreen();
  });

  it('shows the error with Retry when reading failed', async () => {
    const answers: Result<UnitPreferences, SettingsStorageError>[] = [
      err(storageFailed),
      ok({ weight: 'lb', distance: 'metric' }),
    ];
    await renderSettings(
      settingsContainer({
        getUnitPreferences: () => Promise.resolve(answers.shift() ?? err(storageFailed)),
      }),
    );

    expect(await screen.findByLabelText('Could not load units')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('radio', { name: 'lb' })).toBeChecked();
  });

  it('says when the choice could not be saved and keeps the stored one', async () => {
    await renderSettings(
      settingsContainer({ setUnitPreferences: () => Promise.resolve(err(storageFailed)) }),
    );

    await fireEvent.press(await screen.findByRole('radio', { name: 'lb' }));

    expect(await screen.findByText('Could not save the units. Try again.')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'kg' })).toBeChecked();
  });
});
