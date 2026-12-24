import { fireEvent, screen, waitFor } from 'expo-router/testing-library';

import { domainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';
import { FakeLockScreenCues } from '@test/fakes/fake-lock-screen-cues';
import { pendingCalls } from '@test/support/exercise-screen-harness';
import { renderSettings, settingsContainer } from '@test/support/settings-screen-harness';

import type { SettingsStorageError } from '../application/unit-preferences-store';
import type { LockScreenCuesState } from '../domain/lock-screen-cues';

const storageFailed = domainError('settings.storageFailed', 'SQLITE_BUSY');
const HINT = /Turn them on for this app in Android settings/;

describe('Settings → Lock-screen cues (S4-13b, Q4)', () => {
  it('is off on a fresh install, with a one-line explanation and no hint', async () => {
    await renderSettings();

    expect(await screen.findByRole('header', { name: 'Lock-screen cues' })).toBeOnTheScreen();
    expect(await screen.findByRole('radio', { name: 'Cues on' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Cues off' })).toBeChecked();
    expect(screen.getByText(/at each phase change while your phone is locked/)).toBeOnTheScreen();
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
  });

  it('turns on when Android allows notifications', async () => {
    const cues = new FakeLockScreenCues();
    await renderSettings(settingsContainer({ lockScreenCues: cues }));

    await fireEvent.press(await screen.findByRole('radio', { name: 'Cues on' }));

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Cues on' })).toBeChecked());
    expect(cues.requests).toEqual([true]);
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
  });

  it.each(['denied', 'blocked'] as const)(
    'stays off and says how to enable it in Android settings when the dialog answers %s',
    async (answer) => {
      const cues = new FakeLockScreenCues();
      cues.answerDialogWith(answer);
      await renderSettings(settingsContainer({ lockScreenCues: cues }));

      await fireEvent.press(await screen.findByRole('radio', { name: 'Cues on' }));

      expect(await screen.findByText(HINT)).toBeOnTheScreen();
      expect(screen.getByRole('radio', { name: 'Cues off' })).toBeChecked();
    },
  );

  it('turns off again and removes the hint', async () => {
    const cues = new FakeLockScreenCues({ on: true, stored: true, permission: 'granted' });
    await renderSettings(settingsContainer({ lockScreenCues: cues }));
    expect(await screen.findByRole('radio', { name: 'Cues on' })).toBeChecked();

    await fireEvent.press(screen.getByRole('radio', { name: 'Cues off' }));

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Cues off' })).toBeChecked());
    expect(cues.requests).toEqual([false]);
  });

  it('reads off with the hint when Android blocks notifications (permission revoked)', async () => {
    const cues = new FakeLockScreenCues({ on: false, stored: true, permission: 'blocked' });
    await renderSettings(settingsContainer({ lockScreenCues: cues }));

    expect(await screen.findByText(HINT)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Cues off' })).toBeChecked();
  });

  it('reads off with the hint when it was on but Android revoked the permission (denied)', async () => {
    const cues = new FakeLockScreenCues({ on: false, stored: true, permission: 'denied' });
    await renderSettings(settingsContainer({ lockScreenCues: cues }));

    expect(await screen.findByText(HINT)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Cues off' })).toBeChecked();
  });

  it('shows no hint when the user never turned it on, even if Android blocks notifications', async () => {
    const cues = new FakeLockScreenCues({ on: false, stored: false, permission: 'blocked' });
    await renderSettings(settingsContainer({ lockScreenCues: cues }));

    expect(await screen.findByRole('radio', { name: 'Cues off' })).toBeChecked();
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
  });

  it('shows a loading state while the setting is read', async () => {
    const { fn } = pendingCalls<[], Result<LockScreenCuesState, SettingsStorageError>>();
    const cues = new FakeLockScreenCues();
    await renderSettings(
      settingsContainer({
        lockScreenCues: { getLockScreenCues: fn, setLockScreenCues: cues.setLockScreenCues },
      }),
    );

    expect(screen.getByLabelText('Loading lock-screen cues')).toBeOnTheScreen();
  });

  it('shows the error with Retry when reading failed', async () => {
    const cues = new FakeLockScreenCues();
    const answers = [
      err(storageFailed),
      ok({ on: true, stored: true, permission: 'granted' as const }),
    ];
    await renderSettings(
      settingsContainer({
        lockScreenCues: {
          getLockScreenCues: () => Promise.resolve(answers.shift() ?? err(storageFailed)),
          setLockScreenCues: cues.setLockScreenCues,
        },
      }),
    );

    expect(await screen.findByLabelText('Could not load lock-screen cues')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('radio', { name: 'Cues on' })).toBeChecked();
  });

  it('says when the choice could not be saved and keeps the shown one', async () => {
    const cues = new FakeLockScreenCues();
    await renderSettings(
      settingsContainer({
        lockScreenCues: {
          getLockScreenCues: cues.getLockScreenCues,
          setLockScreenCues: () => Promise.resolve(err(storageFailed)),
        },
      }),
    );

    await fireEvent.press(await screen.findByRole('radio', { name: 'Cues on' }));

    expect(await screen.findByText('Could not save this setting. Try again.')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Cues off' })).toBeChecked();
  });
});
