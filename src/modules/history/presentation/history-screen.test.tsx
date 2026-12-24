import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { lightTheme } from '@shared/ui';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aSessionDetail } from '@test/builders/session-detail.builder';
import { aSessionSummary } from '@test/builders/session-record.builder';
import { FakeHistoryUseCases, type FakeSession } from '@test/fakes/fake-history-use-cases';
import { historyContainer, renderHistoryRoutes } from '@test/support/history-screen-harness';
import { unwrap } from '@test/support/unwrap';

import { HistoryScreen } from './history-screen';

const DAY = 86_400_000;
/** 2026-03-15T12:00:00Z. */
const NOON = 1_773_576_000_000;

function session(id: string, name: string | null, daysAgo: number, overrides = {}): FakeSession {
  const detail = aSessionDetail(id, name ?? 'Demo');
  return {
    summary: aSessionSummary({
      id: detail.session.id,
      routineName: name,
      startedAt: unwrap(instantFromEpochMilliseconds(NOON - daysAgo * DAY)),
      ...overrides,
    }),
    detail,
  };
}

async function renderTab(history: FakeHistoryUseCases) {
  return renderHistoryRoutes(
    {
      history: HistoryScreen,
      'history/[sessionId]': () => <Text>Session detail</Text>,
    },
    historyContainer(history),
    '/history',
  );
}

describe('HistoryScreen — the History tab (S4-16)', () => {
  it('shows a loading state while the sessions are read', async () => {
    const history = new FakeHistoryUseCases();
    history.stall();
    await renderTab(history);

    expect(screen.getByLabelText('Loading history')).toBeOnTheScreen();
  });

  it('lists the sessions newest first with name, date, duration and set count', async () => {
    await renderTab(
      new FakeHistoryUseCases([
        session('a', 'Legs', 0, { setCount: 12 }),
        session('b', null, 1, { setCount: 1 }),
      ]),
    );

    const rows = await screen.findAllByRole('button', { name: /sets?(, ended early)?$/ });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAccessibleName(/^Legs, .*Mar.*, 10 min, 12 sets$/);
    expect(rows[1]).toHaveAccessibleName(/^Quick workout, .*Mar.*, 10 min, 1 set$/);
    expect(screen.getByRole('header', { name: 'History' })).toBeOnTheScreen();
  });

  it('marks a workout that ended early', async () => {
    await renderTab(
      new FakeHistoryUseCases([
        session('a', 'Legs', 0, { endedEarly: true }),
        session('b', 'Arms', 1),
      ]),
    );

    expect(await screen.findByText('Ended early')).toBeOnTheScreen();
    expect(screen.getAllByText('Ended early')).toHaveLength(1);
  });

  it('opens the session when its row is pressed', async () => {
    await renderTab(new FakeHistoryUseCases([session('a', 'Legs', 0)]));

    await fireEvent.press(await screen.findByRole('button', { name: /^Legs/ }));

    expect(await screen.findByText('Session detail')).toBeOnTheScreen();
  });

  it('dims a row while it is pressed', async () => {
    await renderTab(new FakeHistoryUseCases([session('a', 'Legs', 0)]));
    const row = await screen.findByRole('button', { name: /^Legs/ });

    await fireEvent(row, 'responderGrant', {
      nativeEvent: { timestamp: 0, touches: [], changedTouches: [] },
      persist: () => undefined,
      currentTarget: { measure: () => undefined },
    });

    expect(row).toHaveStyle({ opacity: lightTheme.interaction.pressedOpacity });
  });

  it('points to the Workout tab when there are no sessions', async () => {
    await renderTab(new FakeHistoryUseCases());

    expect(await screen.findByText(/No workouts yet/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Go to Workout' }));

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
  });

  it('shows the error with Retry when the history cannot be read', async () => {
    const history = new FakeHistoryUseCases([session('a', 'Legs', 0)]);
    history.failStorage();
    await renderTab(history);

    expect(await screen.findByLabelText('Could not load history')).toBeOnTheScreen();
    history.recover();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: /^Legs/ })).toBeOnTheScreen();
  });

  describe('loading more', () => {
    const many = () => [session('a', 'Legs', 0), session('b', 'Arms', 1), session('c', 'Back', 2)];

    it('loads the next page when the end of the list is reached', async () => {
      await renderTab(new FakeHistoryUseCases(many(), 2));
      await screen.findByRole('button', { name: /^Arms/ });
      expect(screen.queryByRole('button', { name: /^Back/ })).not.toBeOnTheScreen();

      await fireEvent(screen.getByTestId('history-list'), 'endReached');

      expect(await screen.findByRole('button', { name: /^Back/ })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: /^Legs/ })).toBeOnTheScreen();
    });

    it('does not ask again once the last page is shown', async () => {
      const history = new FakeHistoryUseCases(many(), 2);
      await renderTab(history);
      await screen.findByRole('button', { name: /^Arms/ });
      await fireEvent(screen.getByTestId('history-list'), 'endReached');
      await screen.findByRole('button', { name: /^Back/ });

      await fireEvent(screen.getByTestId('history-list'), 'endReached');

      expect(history.listCalls).toHaveLength(2);
    });

    it('offers a retry when a further page fails, keeping the rows shown', async () => {
      const history = new FakeHistoryUseCases(many(), 2);
      await renderTab(history);
      await screen.findByRole('button', { name: /^Arms/ });
      history.failStorage();

      await fireEvent(screen.getByTestId('history-list'), 'endReached');
      const retry = await screen.findByRole('button', { name: 'Could not load more. Retry' });
      history.recover();
      await fireEvent.press(retry);

      await waitFor(() => expect(screen.getByRole('button', { name: /^Back/ })).toBeOnTheScreen());
      expect(screen.getByRole('button', { name: /^Legs/ })).toBeOnTheScreen();
    });
  });
});
