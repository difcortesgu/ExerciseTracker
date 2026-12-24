import { fireEvent, render, screen } from '@testing-library/react-native';

import { parseSessionId } from '@shared/domain/ids';
import { unwrap } from '@test/support/unwrap';

import { WorkoutSummaryView, type WorkoutSummaryViewProps } from './workout-summary-view';

const sessionId = unwrap(parseSessionId('saved-1'));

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
    save: { status: 'saved', text: 'Saved to your history', sessionId },
    onRetry: jest.fn(),
    onViewHistory: jest.fn(),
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

    expect(screen.getByLabelText('Squats, set 1/3: 12 reps · 60 kg · RPE 8')).toBeOnTheScreen();
    expect(screen.getByLabelText('Squats, set 2/3: Skipped')).toBeOnTheScreen();
  });

  it('shows a saved workout with View in History and Done', async () => {
    const props = await renderSummary();

    expect(screen.getByText('Saved to your history')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'View in History' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(props.onViewHistory).toHaveBeenCalledWith(sessionId);
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it('shows saving without a way to open the history yet', async () => {
    await renderSummary({ save: { status: 'saving', text: 'Saving to your history' } });

    expect(screen.getByText('Saving to your history')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'View in History' })).not.toBeOnTheScreen();
  });

  it('offers Retry when saving failed, keeping the summary', async () => {
    const props = await renderSummary({
      save: { status: 'failed', text: 'This workout could not be saved.' },
    });

    expect(screen.getByText('This workout could not be saved.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'View in History' })).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it('says so when no set was logged', async () => {
    await renderSummary({ sets: [] });

    expect(screen.getByText('No sets were logged.')).toBeOnTheScreen();
  });
});
