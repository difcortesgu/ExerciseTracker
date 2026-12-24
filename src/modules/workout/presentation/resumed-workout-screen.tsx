import type { ReactElement } from 'react';

import { Button, ErrorState, LoadingState, Screen } from '@shared/ui';

import { StartedPlayer } from './player-screen';
import { QuickWorkoutPlayer } from './quick-workout-player';
import { useBackToWorkoutTab } from './use-back-to-workout-tab';
import { useResumedWorkout } from './use-resumed-workout';

/**
 * The resume route (`app/workout/resume.tsx`, S4-19): continues the workout a killed app left,
 * with the same step and a running clock (timed) or its sets so far (quick).
 */
export function ResumedWorkoutScreen(): ReactElement {
  const resumed = useResumedWorkout();
  const back = useBackToWorkoutTab();

  switch (resumed.status) {
    case 'resuming':
      return (
        <Screen>
          <LoadingState label="Resuming workout" />
        </Screen>
      );
    case 'failed':
      return (
        <Screen>
          <ErrorState title="Could not resume the workout" message={resumed.message} />
          <Button label="Back" onPress={back} />
        </Screen>
      );
    case 'resumed':
      return resumed.workout.kind === 'timed' ? (
        <StartedPlayer session={resumed.workout.session} />
      ) : (
        <QuickWorkoutPlayer session={resumed.workout.session} />
      );
  }
}
