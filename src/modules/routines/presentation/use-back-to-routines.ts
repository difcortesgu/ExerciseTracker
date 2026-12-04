import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { routineRoutes } from './routine-routes';

/** Goes back, or to the Routines tab when the editor was opened directly (a deep link). */
export function useBackToRoutines(): () => void {
  const router = useRouter();
  return useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(routineRoutes.list());
  }, [router]);
}
