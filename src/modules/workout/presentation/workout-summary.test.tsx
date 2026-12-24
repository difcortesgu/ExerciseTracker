import { fireEvent, render, screen } from '@testing-library/react-native';

import { parseSessionId } from '@shared/domain/ids';
import { aSessionSaveFailure, aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';
import { unwrap } from '@test/support/unwrap';

import type { WorkoutSnapshot } from '../application/session/workout-snapshot';

import { WorkoutSummary } from './workout-summary';

const METRIC = { weight: 'kg', distance: 'metric' } as const;

async function renderSummary(snapshot: WorkoutSnapshot) {
  const onViewHistory = jest.fn();
  const onRetry = jest.fn();
  await render(
    <WorkoutSummary
      snapshot={snapshot}
      units={METRIC}
      onRetry={onRetry}
      onViewHistory={onViewHistory}
      onDone={() => undefined}
    />,
  );
  return { onViewHistory, onRetry };
}

describe('WorkoutSummary (S4-20)', () => {
  it('renders nothing before the workout is finished', async () => {
    await renderSummary(aWorkoutSnapshot().build());

    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeOnTheScreen();
  });

  it('reads a finished workout without a save state as being saved', async () => {
    await renderSummary(aWorkoutSnapshot().finished().withSave(null).build());

    expect(screen.getByText('Saving to your history')).toBeOnTheScreen();
  });

  it('opens the saved session with its id', async () => {
    const sessionId = unwrap(parseSessionId('saved-9'));
    const { onViewHistory } = await renderSummary(
      aWorkoutSnapshot().finished().withSave({ status: 'saved', sessionId }).build(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'View in History' }));

    expect(onViewHistory).toHaveBeenCalledWith(sessionId);
  });

  it('retries a failed save', async () => {
    const { onRetry } = await renderSummary(
      aWorkoutSnapshot()
        .finished()
        .withSave({ status: 'failed', error: aSessionSaveFailure() })
        .build(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
