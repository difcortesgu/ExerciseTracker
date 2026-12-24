import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { parseSessionId, type SessionId } from '@shared/domain/ids';
import { Button, ErrorState, LoadingState, Screen } from '@shared/ui';

import { historyRoutes } from './history-routes';
import { SessionDetailContent } from './session-detail-content';
import { useSessionDetail } from './use-session-detail';

const NOT_FOUND_MESSAGE = 'It may have been deleted, or the link is out of date.';
const LOAD_ERROR_MESSAGE = 'This workout could not be read on this phone. Try again.';

function SessionNotFound(): ReactElement {
  const router = useRouter();
  return (
    <Screen>
      <ErrorState title="Workout not found" message={NOT_FOUND_MESSAGE} />
      <Button label="Back to history" onPress={() => router.replace(historyRoutes.list())} />
    </Screen>
  );
}

function LoadedSession({ sessionId }: { readonly sessionId: SessionId }): ReactElement {
  const detail = useSessionDetail(sessionId);
  const { state } = detail;

  if (state.status === 'failed' && state.error.code === 'history.notFound') {
    return <SessionNotFound />;
  }
  if (state.status === 'loaded')
    return <SessionDetailContent detail={detail} session={state.value} />;
  return (
    <Screen title="Session">
      {state.status === 'loading' ? <LoadingState label="Loading session" /> : null}
      {state.status === 'failed' ? (
        <ErrorState
          title="Could not load workout"
          message={LOAD_ERROR_MESSAGE}
          onRetry={detail.reload}
        />
      ) : null}
    </Screen>
  );
}

/**
 * Session detail (S4-17), a stack screen above the tabs: the saved workout with its sets, where
 * values can be corrected and sets or the whole workout deleted. The screen parses the id param.
 */
export function SessionDetailScreen(): ReactElement {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const parsed = typeof sessionId === 'string' ? parseSessionId(sessionId) : null;
  return parsed?.ok ? <LoadedSession sessionId={parsed.value} /> : <SessionNotFound />;
}
