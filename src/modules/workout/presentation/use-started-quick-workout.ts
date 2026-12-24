import { useEffect, useState } from 'react';

import { useDependency } from '@core/presentation';

import type { QuickWorkoutSession } from '../application/quick/quick-workout-session';
import { StartQuickWorkoutToken } from '../application/quick/start-quick-workout';

import { startRefusal, type StartRefusal } from './start-refusal';

export type StartedQuickWorkout =
  | { readonly status: 'starting' }
  | StartRefusal
  | { readonly status: 'started'; readonly session: QuickWorkoutSession };

const STARTING: StartedQuickWorkout = Object.freeze({ status: 'starting' });

/**
 * View model (MVVM) of the quick workout route (S4-18): starts it through `StartQuickWorkout` and
 * holds the session for as long as the screen lives; leaving disposes it (like the timed player).
 */
export function useStartedQuickWorkout(): StartedQuickWorkout {
  const startQuickWorkout = useDependency(StartQuickWorkoutToken);
  const [outcome, setOutcome] = useState<StartedQuickWorkout>(STARTING);

  useEffect(() => {
    let isCurrent = true;
    let started: QuickWorkoutSession | null = null;
    void startQuickWorkout().then((result) => {
      if (!result.ok) {
        if (isCurrent) setOutcome(startRefusal(result.error));
        return;
      }
      if (!isCurrent) {
        result.value.dispose();
        return;
      }
      started = result.value;
      setOutcome({ status: 'started', session: result.value });
    });
    return () => {
      isCurrent = false;
      started?.dispose();
    };
  }, [startQuickWorkout]);

  return outcome;
}
