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

async function openQuickWorkout(): Promise<void> {
  await press('Quick workout');
  await screen.findByRole('button', { name: 'Add exercise' });
}

async function addExercise(name: string): Promise<void> {
  await press('Add exercise');
  const picker = await screen.findByLabelText('Exercise picker');
  await fireEvent.press(
    await within(picker).findByRole('button', { name: new RegExp(`^${name}`) }),
  );
}

async function logSet(exercise: string, reps: string): Promise<void> {
  await press(`Add set to ${exercise}`);
  const sheet = await screen.findByLabelText('Log set');
  await fireEvent.changeText(within(sheet).getByLabelText('Reps'), reps);
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Save' }));
}

describe('QuickWorkoutScreen (S4-18)', () => {
  let app: WorkoutHarness;

  beforeEach(async () => {
    app = await workoutHarness();
    await renderWorkoutApp(app);
  });

  it('starts empty with the elapsed time running and nothing to finish yet', async () => {
    await openQuickWorkout();

    expect(screen.getByRole('header', { name: 'Quick workout' })).toBeOnTheScreen();
    expect(screen.getByText('Add an exercise to start logging sets.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Finish workout' })).toBeDisabled();

    await app.runFor(65);

    expect(screen.getByLabelText('Elapsed 1:05')).toBeOnTheScreen();
  });

  it('adds an exercise from the library picker and logs sets one after another', async () => {
    await openQuickWorkout();

    await addExercise('Pushups');
    expect(await screen.findByRole('header', { name: 'Pushups' })).toBeOnTheScreen();
    await logSet('Pushups', '10');
    expect(await screen.findByText('Set 1 · 10 reps')).toBeOnTheScreen();
    await logSet('Pushups', '8');

    expect(await screen.findByText('Set 2 · 8 reps')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Finish workout' })).toBeEnabled();
  });

  it('prefills the next set from the previous one', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');
    await logSet('Pushups', '10');

    await press('Add set to Pushups');

    expect(
      within(await screen.findByLabelText('Log set')).getByLabelText('Reps'),
    ).toHaveDisplayValue('10');
  });

  it('shows the field errors and keeps the sheet open for invalid values', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');

    await logSet('Pushups', '1000');

    expect(await screen.findByText(/Enter reps between 0 and/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Log set')).toBeOnTheScreen();
  });

  it('corrects a logged set by tapping it', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');
    await logSet('Pushups', '10');

    await press('Edit set 1 of Pushups');
    const sheet = await screen.findByLabelText('Log set');
    await fireEvent.changeText(within(sheet).getByLabelText('Reps'), '12');
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Set 1 · 12 reps')).toBeOnTheScreen();
  });

  it('closes the log sheet without logging', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');
    await press('Add set to Pushups');

    await fireEvent.press(
      within(await screen.findByLabelText('Log set')).getByRole('button', { name: 'Close' }),
    );

    expect(screen.queryByLabelText('Log set')).not.toBeOnTheScreen();
    expect(screen.queryByText(/^Set 1/)).not.toBeOnTheScreen();
  });

  it('finishes, shows the summary saved to the history and opens it there', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');
    await logSet('Pushups', '10');
    await app.runFor(90);

    await press('Finish workout');

    expect(await screen.findByText('Completed')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total time 1 min 30 s')).toBeOnTheScreen();
    expect(screen.getByLabelText('Pushups, set 1: 10 reps')).toBeOnTheScreen();
    expect(await screen.findByText('Saved to your history')).toBeOnTheScreen();
    await press('View in History');

    expect(await screen.findByRole('header', { name: 'Quick workout' })).toBeOnTheScreen();
    expect(await screen.findByText('10 reps')).toBeOnTheScreen();
    expect(app.sessions.saveCount).toBe(1);
  });

  it('asks before ending, then saves it as ended early', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');
    await logSet('Pushups', '10');

    await press('End workout');
    expect(await screen.findByRole('header', { name: 'End workout?' })).toBeOnTheScreen();
    await press('End');

    expect(await screen.findByText('Ended early')).toBeOnTheScreen();
    expect(await screen.findByText('Saved to your history')).toBeOnTheScreen();
  });

  it('keeps going when the end is not confirmed', async () => {
    await openQuickWorkout();

    await press('End workout');
    await press('Keep going');

    expect(screen.getByRole('button', { name: 'Add exercise' })).toBeOnTheScreen();
  });

  it('asks before leaving a running quick workout (Android back)', async () => {
    await openQuickWorkout();

    await act(() => router.back());

    expect(await screen.findByRole('header', { name: 'End workout?' })).toBeOnTheScreen();
  });

  it('returns to the Workout tab on Done and frees the workout slot', async () => {
    await openQuickWorkout();
    await addExercise('Pushups');
    await logSet('Pushups', '10');
    await press('Finish workout');
    await screen.findByText('Saved to your history');

    await press('Done');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Quick workout' })).toBeOnTheScreen(),
    );
    await press('Quick workout');
    expect(await screen.findByRole('button', { name: 'Add exercise' })).toBeOnTheScreen();
  });
});
