import { useEffect, useState } from 'react';

import { useDependency } from '@core/presentation';
import { parseRoutineId } from '@shared/domain/ids';

import { StartWorkoutToken } from '../application/start-workout';
import type { StartWorkoutError } from '../application/workout-errors';
import type { WorkoutSession } from '../application/session/workout-session';

import { startRefusal, type StartRefusal } from './start-refusal';

export type StartedWorkout =
  | { readonly status: 'starting' }
  | StartRefusal
  | { readonly status: 'started'; readonly session: WorkoutSession };

const STARTING: StartedWorkout = Object.freeze({ status: 'starting' });
const NOT_FOUND_MESSAGE = 'Routine not found';
const NOT_FOUND: StartedWorkout = Object.freeze({ status: 'failed', message: NOT_FOUND_MESSAGE });
const NOT_READY = "This routine can't be started: it has problems";
const START_FAILED = 'This workout could not be started. Try again.';

/** One readable sentence per failure; technical details stay in the log. */
function startFailure(error: StartWorkoutError): StartedWorkout {
  switch (error.code) {
    case 'routines.notFound':
      return NOT_FOUND;
    case 'routines.notReady':
      return { status: 'failed', message: NOT_READY };
    case 'workout.alreadyRunning':
    case 'workout.unfinishedWorkout':
    case 'workout.journalStorage':
      return startRefusal(error);
    default:
      return { status: 'failed', message: START_FAILED };
  }
}

/**
 * View model (MVVM) of the player route (S3-16, S3-17): starts the routine through `StartWorkout`
 * and holds the session for as long as the screen lives (A2); leaving disposes it (releases the
 * ticker, keep-awake and sounds). A session that arrives after the screen is gone is disposed at
 * once. An invalid route id is "Routine not found" and starts nothing.
 */
export function useStartedWorkout(rawRoutineId: string | undefined): StartedWorkout {
  const startWorkout = useDependency(StartWorkoutToken);
  const parsed = parseRoutineId(rawRoutineId ?? '');
  const routineId = parsed.ok ? parsed.value : null;
  const [outcome, setOutcome] = useState<StartedWorkout>(STARTING);

  useEffect(() => {
    if (routineId === null) return undefined;
    let isCurrent = true;
    let started: WorkoutSession | null = null;
    void startWorkout(routineId).then((result) => {
      if (!result.ok) {
        if (isCurrent) setOutcome(startFailure(result.error));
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
  }, [routineId, startWorkout]);

  return routineId === null ? NOT_FOUND : outcome;
}
