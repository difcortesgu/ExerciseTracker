import type { Href } from 'expo-router';

import type { SessionId } from '@shared/domain/ids';

/** The History routes (`app/(tabs)/history.tsx`, `app/history/[sessionId].tsx`) and the Workout tab. */
export const historyRoutes = Object.freeze({
  detail: (sessionId: SessionId): Href => ({
    pathname: '/history/[sessionId]',
    params: { sessionId },
  }),
  list: (): Href => '/history',
  workoutTab: (): Href => '/',
});
