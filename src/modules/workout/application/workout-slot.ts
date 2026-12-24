import { createToken } from '@shared/application/di/token';
import { err, type Result } from '@shared/domain/result';

import { workoutAlreadyRunning, type WorkoutAlreadyRunningError } from './workout-errors';

/** What an attempt holding the slot gets. */
export interface SlotLease {
  /** Settles (never rejects) once the previous session's disposal deliveries have landed (M1). */
  readonly previousDisposal: Promise<void>;
  /** Hand to the session: called when it is disposed, frees the slot. */
  readonly onDispose: (settled: Promise<void>) => void;
}

/**
 * The one-workout slot (A2, S4-09, S4-15) shared by `StartWorkout`, `StartQuickWorkout` and
 * `ResumeWorkout`: only one session exists at a time, never a global. An attempt that fails
 * (`err`) frees the slot again; a successful one keeps it until its session is disposed.
 */
export interface WorkoutSlot {
  take<T, E>(
    attempt: (lease: SlotLease) => Promise<Result<T, E>>,
  ): Promise<Result<T, E | WorkoutAlreadyRunningError>>;
}

export const WorkoutSlotToken = createToken<WorkoutSlot>('workout.WorkoutSlot');

/**
 * **Factory** of the slot (moved out of `StartWorkout`, S4-09). A take requested while another is
 * still in flight waits until that one has settled (and its caller has reacted), then checks the
 * slot: so a React StrictMode remount, whose first start is disposed on arrival, still starts.
 */
export function createWorkoutSlot(): WorkoutSlot {
  let slot: 'free' | 'taken' = 'free';
  let inFlight: Promise<unknown> | null = null;
  let previousDisposal: Promise<void> = Promise.resolve();
  const onDispose = (settled: Promise<void>) => {
    previousDisposal = settled;
    slot = 'free';
  };

  const take: WorkoutSlot['take'] = (attempt) => {
    if (inFlight !== null) return inFlight.then(() => take(attempt));
    if (slot === 'taken') return Promise.resolve(err(workoutAlreadyRunning()));
    slot = 'taken';
    // Not `async`: the caller gets the very promise in flight, so its reactions (e.g. disposing
    // on arrival) run before a waiting take re-checks the slot.
    const started = attempt({ previousDisposal, onDispose }).then((result) => {
      if (!result.ok) slot = 'free';
      return result;
    });
    inFlight = started;
    void started.then(() => {
      inFlight = null;
    });
    return started;
  };
  return Object.freeze({ take });
}
