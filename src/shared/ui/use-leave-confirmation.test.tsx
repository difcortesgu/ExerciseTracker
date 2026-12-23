import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { Pressable, Text } from 'react-native';

import { Dialog } from './dialog';
import { useLeaveConfirmation, type LeaveConfirmationOptions } from './use-leave-confirmation';

function Home(): ReactElement {
  return <Text>Home screen</Text>;
}

function guardedScreen(options: Partial<LeaveConfirmationOptions>) {
  return function Guarded(): ReactElement {
    const guard = useLeaveConfirmation({
      shouldConfirm: true,
      title: 'End workout?',
      message: 'Sure?',
      confirmLabel: 'End',
      stayLabel: 'Keep going',
      ...options,
    });
    return (
      <>
        <Text>Guarded screen</Text>
        {/* A confirm that reaches the guard while nothing is blocked (e.g. a stale tap). */}
        <Pressable accessibilityRole="button" onPress={guard.dialog.actions[0]?.onPress}>
          <Text>Stale confirm</Text>
        </Pressable>
        <Dialog {...guard.dialog} />
      </>
    );
  };
}

async function openGuarded(options: Partial<LeaveConfirmationOptions> = {}) {
  await renderRouter({ index: Home, guarded: guardedScreen(options) });
  await act(() => router.push('/guarded'));
  await screen.findByText('Guarded screen');
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

describe('useLeaveConfirmation', () => {
  it('asks with the given texts when leaving while it should confirm', async () => {
    await openGuarded();

    await act(() => router.back());

    expect(await screen.findByRole('header', { name: 'End workout?' })).toBeOnTheScreen();
    expect(screen.getByText('Sure?')).toBeOnTheScreen();
    expect(screen.getByText('Guarded screen')).toBeOnTheScreen();
  });

  it('stays on the screen when the user keeps going', async () => {
    await openGuarded();
    await act(() => router.back());

    await press('Keep going');

    expect(screen.queryByRole('header', { name: 'End workout?' })).not.toBeOnTheScreen();
    expect(screen.getByText('Guarded screen')).toBeOnTheScreen();
  });

  it("treats Android's back on the dialog as staying", async () => {
    await openGuarded();
    await act(() => router.back());

    await fireEvent(await screen.findByTestId('dialog'), 'requestClose');

    expect(screen.queryByRole('header', { name: 'End workout?' })).not.toBeOnTheScreen();
    expect(screen.getByText('Guarded screen')).toBeOnTheScreen();
  });

  it('runs the confirm action first and then leaves', async () => {
    const onConfirm = jest.fn(() => Promise.resolve());
    await openGuarded({ onConfirm });
    await act(() => router.back());

    await press('End');

    expect(await screen.findByText('Home screen')).toBeOnTheScreen();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('leaves without asking when there is nothing to confirm', async () => {
    await openGuarded({ shouldConfirm: false });

    await act(() => router.back());

    expect(await screen.findByText('Home screen')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'End workout?' })).not.toBeOnTheScreen();
  });

  it('ignores a confirm while nothing is blocked and keeps guarding', async () => {
    const onConfirm = jest.fn();
    await openGuarded({ onConfirm });

    await press('Stale confirm');
    await act(() => router.back());

    expect(onConfirm).not.toHaveBeenCalled();
    expect(await screen.findByRole('header', { name: 'End workout?' })).toBeOnTheScreen();
    expect(screen.getByText('Guarded screen')).toBeOnTheScreen();
  });
});
