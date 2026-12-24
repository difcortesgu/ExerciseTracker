import { router } from 'expo-router';
import { act, fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { createWeight } from '@shared/domain/weight';
import { aSessionDetail } from '@test/builders/session-detail.builder';
import { aSessionSummary } from '@test/builders/session-record.builder';
import { aCompletedSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';
import { FakeHistoryUseCases, type FakeSession } from '@test/fakes/fake-history-use-cases';
import { historyContainer, renderHistoryRoutes } from '@test/support/history-screen-harness';
import { aRepsWorkStep, aTimelineExercise } from '@test/builders/timeline.builder';
import { unwrap } from '@test/support/unwrap';

import type { SessionDetail } from '../application/history-dtos';

import { SessionDetailScreen } from './session-detail-screen';

function sessionOf(detail: SessionDetail): FakeSession {
  return { summary: aSessionSummary({ id: detail.session.id }), detail };
}

const two = () =>
  aSessionDetail('s1', 'Legs', [
    aCompletedSetLog({
      stepIndex: 3,
      step: aRepsWorkStep({ set: { number: 1, of: 2 } }),
      durationSeconds: 35,
      restTakenSeconds: 60,
    }),
    aCompletedSetLog({
      stepIndex: 5,
      step: aRepsWorkStep({ set: { number: 2, of: 2 } }),
      values: { reps: 8 },
      durationSeconds: 30,
    }),
  ]);

async function renderDetail(
  history: FakeHistoryUseCases,
  units?: Parameters<typeof historyContainer>[1],
) {
  const rendered = await renderHistoryRoutes(
    {
      history: () => <Text>History list</Text>,
      'history/[sessionId]': SessionDetailScreen,
    },
    historyContainer(history, units),
    '/history',
  );
  await act(() => router.push('/history/s1'));
  return rendered;
}

const withSession = (detail: SessionDetail = two()) => new FakeHistoryUseCases([sessionOf(detail)]);

describe('SessionDetailScreen (S4-17)', () => {
  it('shows a loading state while the session is read', async () => {
    const history = withSession();
    history.stall();
    await renderDetail(history);

    expect(screen.getByLabelText('Loading session')).toBeOnTheScreen();
  });

  it('shows the routine, how it ended, the totals and the sets grouped by exercise', async () => {
    await renderDetail(withSession());

    expect(await screen.findByRole('header', { name: 'Legs' })).toBeOnTheScreen();
    expect(screen.getByText('Completed')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total time 10 min')).toBeOnTheScreen();
    expect(screen.getByLabelText('Rest time 2 min 50 s')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Bodyweight Squat' })).toBeOnTheScreen();
    expect(screen.getByText('12 reps')).toBeOnTheScreen();
    expect(screen.getByText('Work 35 s · Rest 1 min')).toBeOnTheScreen();
    expect(screen.getByText('8 reps')).toBeOnTheScreen();
  });

  it('marks a skipped set and offers no edit for it', async () => {
    await renderDetail(
      withSession(aSessionDetail('s1', 'Legs', [aSkippedSetLog({ stepIndex: 3 })])),
    );

    expect(await screen.findByText('Skipped')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Edit set/ })).not.toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Delete set 1 of Bodyweight Squat' }),
    ).toBeOnTheScreen();
  });

  it('shows weights in the preferred unit', async () => {
    const log = aCompletedSetLog({
      stepIndex: 3,
      step: aRepsWorkStep({ exercise: aTimelineExercise('squat', 'Squat', ['reps', 'weight']) }),
      values: { weight: unwrap(createWeight(60, 'kg')) },
    });
    await renderDetail(withSession(aSessionDetail('s1', 'Legs', [log])), {
      weight: 'lb',
      distance: 'metric',
    });

    expect(await screen.findByText('12 reps · 132.28 lb')).toBeOnTheScreen();
  });

  it('says so when the session no longer exists', async () => {
    await renderDetail(new FakeHistoryUseCases([]));

    expect(await screen.findByLabelText('Workout not found')).toBeOnTheScreen();
  });

  it('offers a way back to the history when the session no longer exists', async () => {
    await renderDetail(new FakeHistoryUseCases([]));

    await fireEvent.press(await screen.findByRole('button', { name: 'Back to history' }));

    expect(await screen.findByText('History list')).toBeOnTheScreen();
  });

  it('shows the error with Retry when the session cannot be read', async () => {
    const history = withSession();
    history.failStorage();
    await renderDetail(history);

    expect(await screen.findByLabelText('Could not load workout')).toBeOnTheScreen();
    history.recover();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('header', { name: 'Legs' })).toBeOnTheScreen();
  });

  describe('editing a set', () => {
    const openEditor = async () => {
      await renderDetail(withSession());
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Edit set 1 of Bodyweight Squat' }),
      );
    };

    it('opens the shared set form with the saved values and shows the new values after Save', async () => {
      await openEditor();
      const form = screen.getByLabelText('Log set');
      expect(within(form).getByLabelText('Reps')).toHaveDisplayValue('12');

      await fireEvent.changeText(within(form).getByLabelText('Reps'), '9');
      await fireEvent.press(within(form).getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('9 reps')).toBeOnTheScreen();
      expect(screen.queryByLabelText('Log set')).not.toBeOnTheScreen();
    });

    it('shows the field errors and keeps the form open for invalid input', async () => {
      await openEditor();

      await fireEvent.changeText(screen.getByLabelText('Reps'), '1000');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText(/Enter reps between 0 and/)).toBeOnTheScreen();
      expect(screen.getByLabelText('Log set')).toBeOnTheScreen();
    });

    it('says the set could not be saved when storing fails, and keeps the form open', async () => {
      const history = withSession();
      await renderDetail(history);
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Edit set 1 of Bodyweight Squat' }),
      );
      history.failStorage();

      await fireEvent.changeText(screen.getByLabelText('Reps'), '9');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('This set could not be saved.')).toBeOnTheScreen();
      expect(screen.getByLabelText('Log set')).toBeOnTheScreen();
    });

    it('closes without saving', async () => {
      await openEditor();

      await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

      expect(screen.queryByLabelText('Log set')).not.toBeOnTheScreen();
      expect(screen.getByText('12 reps')).toBeOnTheScreen();
    });

    it('asks before leaving with unsaved edits; Keep editing stays', async () => {
      await openEditor();
      await fireEvent.changeText(screen.getByLabelText('Reps'), '9');

      await act(() => router.back());

      expect(await screen.findByRole('header', { name: 'Discard changes?' })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
      expect(screen.getByLabelText('Log set')).toBeOnTheScreen();
    });

    it('leaves at once when nothing was changed', async () => {
      await openEditor();

      await act(() => router.back());

      expect(await screen.findByText('History list')).toBeOnTheScreen();
    });
  });

  describe('deleting', () => {
    it('asks before deleting a set, then removes it', async () => {
      const history = withSession();
      await renderDetail(history);

      await fireEvent.press(
        await screen.findByRole('button', { name: 'Delete set 1 of Bodyweight Squat' }),
      );
      expect(await screen.findByRole('header', { name: 'Delete this set?' })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));

      await waitFor(() => expect(screen.queryByText('12 reps')).not.toBeOnTheScreen());
      expect(screen.getByText('8 reps')).toBeOnTheScreen();
      expect(history.deletedLogs).toHaveLength(1);
    });

    it("keeps the set when the delete dialog is dismissed with Android's back", async () => {
      const history = withSession();
      await renderDetail(history);
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Delete set 1 of Bodyweight Squat' }),
      );

      await fireEvent(await screen.findByTestId('dialog'), 'requestClose');

      await waitFor(() =>
        expect(screen.queryByRole('header', { name: 'Delete this set?' })).not.toBeOnTheScreen(),
      );
      expect(history.deletedLogs).toEqual([]);
    });

    it('keeps the set when the delete is cancelled', async () => {
      const history = withSession();
      await renderDetail(history);

      await fireEvent.press(
        await screen.findByRole('button', { name: 'Delete set 1 of Bodyweight Squat' }),
      );
      await fireEvent.press(await screen.findByRole('button', { name: 'Cancel' }));

      expect(screen.getByText('12 reps')).toBeOnTheScreen();
      expect(history.deletedLogs).toEqual([]);
    });

    it('asks before deleting the workout, then returns to the list', async () => {
      const history = withSession();
      await renderDetail(history);

      await fireEvent.press(await screen.findByRole('button', { name: 'Delete workout' }));
      expect(await screen.findByRole('header', { name: 'Delete this workout?' })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('History list')).toBeOnTheScreen();
      expect(history.deletedSessions).toHaveLength(1);
    });

    it('says no sets are left after the last one is deleted, keeping the workout', async () => {
      const history = withSession(aSessionDetail('s1', 'Legs'));
      await renderDetail(history);
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Delete set 1 of Bodyweight Squat' }),
      );

      await fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('No sets are left in this workout.')).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: 'Legs' })).toBeOnTheScreen();
    });

    it('goes to the history list after deleting a workout opened from a link', async () => {
      await renderHistoryRoutes(
        {
          history: () => <Text>History list</Text>,
          'history/[sessionId]': SessionDetailScreen,
        },
        historyContainer(withSession()),
        '/history/s1',
      );

      await fireEvent.press(await screen.findByRole('button', { name: 'Delete workout' }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('History list')).toBeOnTheScreen();
    });

    it('says so and stays when a delete fails', async () => {
      const history = withSession();
      await renderDetail(history);
      await fireEvent.press(await screen.findByRole('button', { name: 'Delete workout' }));
      history.failStorage();

      await fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('That could not be saved. Try again.')).toBeOnTheScreen();
      expect(screen.queryByText('History list')).not.toBeOnTheScreen();
    });
  });
});
