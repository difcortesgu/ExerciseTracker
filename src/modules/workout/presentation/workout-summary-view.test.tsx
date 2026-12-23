import { fireEvent, render, screen } from '@testing-library/react-native';

import { WorkoutSummaryView, type WorkoutSummaryViewProps } from './workout-summary-view';

async function renderSummary(overrides: Partial<WorkoutSummaryViewProps> = {}) {
  const props: WorkoutSummaryViewProps = {
    routineName: 'Demo circuit',
    outcome: 'Completed',
    totals: [
      { label: 'Total time', value: '12:30' },
      { label: 'Work time', value: '6:00' },
      { label: 'Rest time', value: '6:20' },
      { label: 'Paused time', value: '0:10' },
    ],
    sets: [
      { key: '2', title: 'Pushups, set 1/3', detail: '15 reps', skipped: false },
      { key: '5', title: 'Squats, set 1/3', detail: '12 reps · 60 kg · RPE 8', skipped: false },
      { key: '8', title: 'Squats, set 2/3', detail: 'Skipped', skipped: true },
    ],
    note: 'Workouts are saved to your history from the next update',
    onEditSet: jest.fn(),
    onDone: jest.fn(),
    ...overrides,
  };
  await render(<WorkoutSummaryView {...props} />);
  return props;
}

describe('WorkoutSummaryView', () => {
  it('shows the routine, the outcome and the totals', async () => {
    await renderSummary();

    expect(screen.getByRole('header', { name: 'Demo circuit' })).toBeOnTheScreen();
    expect(screen.getByText('Completed')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total time 12:30')).toBeOnTheScreen();
    expect(screen.getByLabelText('Paused time 0:10')).toBeOnTheScreen();
  });

  it('marks an ended workout', async () => {
    await renderSummary({ outcome: 'Ended early' });

    expect(screen.getByText('Ended early')).toBeOnTheScreen();
  });

  it('lists every set with its values, skipped sets marked', async () => {
    await renderSummary();

    expect(
      screen.getByRole('button', { name: 'Squats, set 1/3: 12 reps · 60 kg · RPE 8' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Squats, set 2/3: Skipped' })).toBeOnTheScreen();
  });

  it('opens a set for editing when it is tapped', async () => {
    const props = await renderSummary();

    await fireEvent.press(screen.getByRole('button', { name: 'Pushups, set 1/3: 15 reps' }));

    expect(props.onEditSet).toHaveBeenCalledWith('2');
  });

  it('shows the note about saving and a Done button', async () => {
    const props = await renderSummary();

    expect(
      screen.getByText('Workouts are saved to your history from the next update'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('says so when no set was logged', async () => {
    await renderSummary({ sets: [] });

    expect(screen.getByText('No sets were logged.')).toBeOnTheScreen();
  });
});
