/**
 * S4-22 — Sprint 4 demo acceptance test (outside-in; Jest, no E2E).
 *
 * Drives the app as the user does (accessibility labels only) with the real use cases, session,
 * history and notification planner over fakes (clock, ticker, lifecycle, scheduler, repositories):
 * demo criteria 1 (lock-screen notifications), 4 (History after a finished and an ended
 * workout), 5 (open, edit, delete), 6 (prefill from the last session) and 7 (quick workout).
 * The Settings toggle itself is covered by its own screen test; here the use case behind it turns
 * the setting on. Criteria 2, 3 and 8 are screen tests and phone checks.
 */
import '@test/support/routine-animation-harness';
import { router } from 'expo-router';
import { act, fireEvent, screen, waitFor, within } from 'expo-router/testing-library';

import {
  renderWorkoutApp,
  workoutHarness,
  type WorkoutHarness,
} from '@test/support/workout-app-harness';

jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));

async function startDemo(): Promise<void> {
  await press(/^Demo circuit/);
  await press('Start');
  await screen.findByText('Get ready');
}

/** Presses Done on the Squats set running now and saves `weight` kg and RPE `rpe` on its sheet. */
async function finishSquats(rpe: number, weight: string): Promise<void> {
  await press('Done');
  const sheet = await screen.findByLabelText('Log set');
  await fireEvent.changeText(within(sheet).getByLabelText('Weight (kg)'), weight);
  await fireEvent.press(within(sheet).getByRole('checkbox', { name: String(rpe) }));
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Save' }));
}

/** Ends the running workout early and waits for the summary to say it was saved. */
async function endEarly(): Promise<void> {
  await press('End workout');
  await press('End');
  await screen.findByText('Ended early');
  await screen.findByText('Saved to your history');
}

async function showHistory(): Promise<void> {
  await act(() => router.replace('/history'));
}

describe('Sprint 4 demo (S4-22)', () => {
  let app: WorkoutHarness;

  beforeEach(async () => {
    app = await workoutHarness();
    await renderWorkoutApp(app);
  });

  it('criterion 1: lock-screen cues are planned when the phone is locked and gone on return', async () => {
    await app.lockScreenCues.setLockScreenCues(true);
    await startDemo();
    await app.runFor(20); // during the first Pushups set, phase changes follow
    expect(app.notifications.pending).toHaveLength(0);

    await act(async () => {
      app.lifecycle.moveTo('background');
    });
    await waitFor(() => expect(app.notifications.pending.length).toBeGreaterThan(0));
    const [next] = app.notifications.pending;
    expect(next?.title).toBeTruthy();

    await act(async () => {
      app.lifecycle.moveTo('active');
    });
    await waitFor(() => expect(app.notifications.pending).toHaveLength(0));
    expect(screen.queryByText('Lock-screen cues are off')).not.toBeOnTheScreen();
  });

  it('criteria 4, 5, 6: History lists the saved workouts, a session can be corrected and deleted, the next run is prefilled with the last weight', async () => {
    // A finished workout: runs to the Squats set, logs RPE 8, then ends early (criterion 4).
    await startDemo();
    await app.runUntil(72);
    await finishSquats(8, '50');
    await endEarly();
    await press('View in History');

    // Criterion 5: the session shows its sets; a value is edited and one set deleted.
    expect(await screen.findByRole('header', { name: 'Demo circuit' })).toBeOnTheScreen();
    expect(screen.getByText('Ended early')).toBeOnTheScreen();
    const editButtons = await screen.findAllByRole('button', { name: /^Edit set/ });
    await fireEvent.press(editButtons[editButtons.length - 1] as (typeof editButtons)[number]);
    const sheet = await screen.findByLabelText('Log set');
    await fireEvent.changeText(within(sheet).getByLabelText('Reps'), '9');
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/^9 reps/)).toBeOnTheScreen();
    const deletes = screen.getAllByRole('button', { name: /^Delete set/ });
    const before = deletes.length;
    await fireEvent.press(deletes[0] as (typeof deletes)[number]);
    await press('Delete');
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Delete set/ })).toHaveLength(before - 1),
    );

    // The History tab shows the workout, marked "Ended early" (criterion 4).
    await showHistory();
    expect(await screen.findByText('Ended early')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Demo circuit, .*ended early$/ })).toBeOnTheScreen();

    // Criterion 6: the same routine again starts with the last session's weight (targets come first).
    await act(() => router.replace('/'));
    await startDemo();
    await app.runFor(72);
    await press('Done');
    const prefilled = await screen.findByLabelText('Log set');
    expect(within(prefilled).getByLabelText('Weight (kg)')).toHaveDisplayValue('50');
    await fireEvent.press(within(prefilled).getByRole('button', { name: 'Close' }));
    await endEarly();

    // Deleting a whole session asks first and empties the list again.
    await showHistory();
    const rows = await screen.findAllByRole('button', { name: /^Demo circuit/ });
    expect(rows).toHaveLength(2);
    await fireEvent.press(rows[0] as (typeof rows)[number]);
    await press('Delete workout');
    await press('Delete');
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Demo circuit/ })).toHaveLength(1),
    );
  });

  it('criterion 7: a quick workout with two exercises is saved and appears in History', async () => {
    await press('Quick workout');
    for (const name of ['Pushups', 'Squats']) {
      await press('Add exercise');
      const picker = await screen.findByLabelText('Exercise picker');
      await fireEvent.press(
        await within(picker).findByRole('button', { name: new RegExp(`^${name}`) }),
      );
      await press(`Add set to ${name}`);
      const sheet = await screen.findByLabelText('Log set');
      await fireEvent.changeText(within(sheet).getByLabelText('Reps'), '10');
      await fireEvent.press(within(sheet).getByRole('button', { name: 'Save' }));
    }

    await press('Finish workout');
    await screen.findByText('Saved to your history');
    await showHistory();

    expect(
      await screen.findByRole('button', { name: /^Quick workout, .*2 sets$/ }),
    ).toBeOnTheScreen();
  });
});
