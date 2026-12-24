import { useEffect, useState } from 'react';

import { useDependency } from '@core/presentation';

import { ResumeWorkoutToken, type ResumedWorkout } from '../application/resume/resume-workout';

export type ResumedWorkoutState =
  | { readonly status: 'resuming' }
  | { readonly status: 'failed'; readonly message: string }
  | { readonly status: 'resumed'; readonly workout: ResumedWorkout };

const RESUMING: ResumedWorkoutState = Object.freeze({ status: 'resuming' });
const NOTHING_TO_RESUME = 'There is no workout to resume any more.';
const RESUME_FAILED = 'The workout could not be resumed. Try again.';

const disposeOf = (workout: ResumedWorkout): void => workout.session.dispose();

/**
 * View model (MVVM) of the resume route (S4-19): `ResumeWorkout` rebuilds the workout the app was
 * killed in (timed or quick) and the screen holds it for as long as it lives; leaving disposes it.
 */
export function useResumedWorkout(): ResumedWorkoutState {
  const resumeWorkout = useDependency(ResumeWorkoutToken);
  const [outcome, setOutcome] = useState<ResumedWorkoutState>(RESUMING);

  useEffect(() => {
    let isCurrent = true;
    let resumed: ResumedWorkout | null = null;
    void resumeWorkout().then((result) => {
      if (!result.ok) {
        const message =
          result.error.code === 'workout.noJournal' ? NOTHING_TO_RESUME : RESUME_FAILED;
        if (isCurrent) setOutcome({ status: 'failed', message });
        return;
      }
      if (!isCurrent) {
        disposeOf(result.value);
        return;
      }
      resumed = result.value;
      setOutcome({ status: 'resumed', workout: result.value });
    });
    return () => {
      isCurrent = false;
      if (resumed !== null) disposeOf(resumed);
    };
  }, [resumeWorkout]);

  return outcome;
}
