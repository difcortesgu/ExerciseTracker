import { Redirect } from 'expo-router';
import type { ReactElement } from 'react';

import { Button, ErrorState, LoadingState, Screen } from '@shared/ui';

import { QuickWorkoutPlayer } from './quick-workout-player';
import { useBackToWorkoutTab } from './use-back-to-workout-tab';
import { useStartedQuickWorkout } from './use-started-quick-workout';
import { workoutRoutes } from './workout-routes';

/**
 * The quick workout route (`app/workout/quick.tsx`, S4-18): starts a workout without a routine and
 * shows it. Leaving while running asks first; the session lives as long as this screen.
 */
export function QuickWorkoutScreen(): ReactElement {
  const started = useStartedQuickWorkout();
  const back = useBackToWorkoutTab();

  switch (started.status) {
    case 'starting':
      return (
        <Screen>
          <LoadingState label="Starting workout" />
        </Screen>
      );
    case 'unfinished':
      // B4-2: the Workout tab re-reads the journal on focus and shows "Resume workout?".
      return <Redirect href={workoutRoutes.tab()} />;
    case 'failed':
      return (
        <Screen>
          <ErrorState title="Could not start the workout" message={started.message} />
          <Button label="Back" onPress={back} />
        </Screen>
      );
    case 'started':
      return <QuickWorkoutPlayer session={started.session} />;
  }
}
