import type { Href } from 'expo-router';

import type { RoutineId, SessionId } from '@shared/domain/ids';

/** The player route (`app/workout/[routineId].tsx`) and the Routines tab the Workout tab points to. */
export const workoutRoutes = Object.freeze({
  player: (routineId: RoutineId): Href => ({
    pathname: '/workout/[routineId]',
    params: { routineId },
  }),
  /** The saved session in the History (`app/history/[sessionId].tsx`, S4-20). */
  session: (sessionId: SessionId): Href => ({
    pathname: '/history/[sessionId]',
    params: { sessionId },
  }),
  /** The Settings tab, where Lock-screen cues are turned on (S4-19). */
  settings: (): Href => '/settings',
  /** The resumed workout (`app/workout/resume.tsx`, S4-19) and the quick workout (S4-18). */
  resume: (): Href => '/workout/resume',
  quick: (): Href => '/workout/quick',
  routines: (): Href => '/routines',
  tab: (): Href => '/',
});
