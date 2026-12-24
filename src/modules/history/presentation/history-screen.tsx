import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { FlatList } from 'react-native';

import { Button, EmptyState, ErrorState, LoadingState, Screen } from '@shared/ui';

import type { SessionSummary } from '../application/history-dtos';

import { historyRoutes } from './history-routes';
import { SessionRow } from './session-row';
import { useSessionList, type SessionList } from './use-session-list';

const LOAD_ERROR_MESSAGE = 'Your workouts could not be read on this phone. Try again.';
const EMPTY_MESSAGE = 'No workouts yet. Finish one and it shows up here.';

function ListFooter({ list }: { readonly list: SessionList }): ReactElement | null {
  if (list.moreStatus === 'loading') return <LoadingState label="Loading more" />;
  if (list.moreStatus === 'failed') {
    return (
      <Button label="Could not load more. Retry" variant="secondary" onPress={list.loadMore} />
    );
  }
  return null;
}

/**
 * History tab (S4-16): the saved workouts, newest first, from `ListSessions`. Reaching the end of
 * the list loads the next page; a row opens the session. The list refreshes when the tab is shown
 * again.
 */
export function HistoryScreen(): ReactElement {
  const list = useSessionList();
  const router = useRouter();
  const { state } = list;
  const open = ({ id }: SessionSummary) => router.push(historyRoutes.detail(id));

  return (
    <Screen title="History">
      {state.status === 'loading' ? <LoadingState label="Loading history" /> : null}
      {state.status === 'failed' ? (
        <ErrorState
          title="Could not load history"
          message={LOAD_ERROR_MESSAGE}
          onRetry={list.reload}
        />
      ) : null}
      {state.status === 'loaded' && state.value.length === 0 ? (
        <EmptyState
          message={EMPTY_MESSAGE}
          action={{
            label: 'Go to Workout',
            onPress: () => router.navigate(historyRoutes.workoutTab()),
          }}
        />
      ) : null}
      {state.status === 'loaded' && state.value.length > 0 ? (
        <FlatList
          testID="history-list"
          data={state.value}
          keyExtractor={(summary) => summary.id}
          renderItem={({ item }) => <SessionRow summary={item} onOpen={open} />}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={<ListFooter list={list} />}
        />
      ) : null}
    </Screen>
  );
}
