import type { Href } from 'expo-router';

import type { RoutineId } from '@shared/domain/ids';

/** The routine editor routes (`app/routines/new.tsx`, `app/routines/[id].tsx`) and the tab. */
export const routineRoutes = Object.freeze({
  list: (): Href => '/routines',
  create: (): Href => '/routines/new',
  edit: (id: RoutineId): Href => ({ pathname: '/routines/[id]', params: { id } }),
});
