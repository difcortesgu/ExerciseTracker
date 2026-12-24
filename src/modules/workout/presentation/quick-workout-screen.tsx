import type { ReactElement } from 'react';

import { Button, ErrorState, LoadingState, Screen } from '@shared/ui';

import { QuickWorkoutPlayer } from './quick-workout-player';
import { useBackToWorkoutTab } from './use-back-to-workout-tab';
import { useStartedQuickWorkout } from './use-started-quick-workout';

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
