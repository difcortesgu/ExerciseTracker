import { createToken } from '@shared/application/di/token';
import type { Result } from '@shared/domain/result';

import type { WorkoutAlreadyRunningError } from '../workout-errors';

import type { QuickWorkoutSession } from './quick-workout-session';

/**
 * Use case (S4-15, Q2): starts an empty quick workout, writes its journal header and takes the
 * one-workout slot shared with `StartWorkout` and `ResumeWorkout` (A2). Never rejects.
 */
export type StartQuickWorkout = () => Promise<
  Result<QuickWorkoutSession, WorkoutAlreadyRunningError>
>;

export const StartQuickWorkoutToken = createToken<StartQuickWorkout>('workout.StartQuickWorkout');
