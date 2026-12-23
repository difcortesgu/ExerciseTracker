import type { Href } from 'expo-router';

import type { RoutineId } from '@shared/domain/ids';

/** The player route (`app/workout/[routineId].tsx`) and the Routines tab the Workout tab points to. */
export const workoutRoutes = Object.freeze({
  player: (routineId: RoutineId): Href => ({
    pathname: '/workout/[routineId]',
    params: { routineId },
  }),
  routines: (): Href => '/routines',
  tab: (): Href => '/',
});
