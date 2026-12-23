import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { workoutRoutes } from './workout-routes';

/** Goes back, or to the Workout tab when the player was opened directly (a deep link). */
export function useBackToWorkoutTab(): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(workoutRoutes.tab());
  }, [router]);
}
