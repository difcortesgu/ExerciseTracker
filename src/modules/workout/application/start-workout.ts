import type { GetWorkoutPlan } from '@modules/routines';
import { createToken } from '@shared/application/di/token';
import type { RoutineId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { WorkoutSessionDependencies, WorkoutSession } from './workout-session';
import type { StartWorkoutError } from './workout-errors';

/**
 * Use case: start a workout of a Ready routine (S3-11, S3-16). Loads the plan (`GetWorkoutPlan`,
 * routines public API), maps it 1:1 into the timeline (`plan-to-timeline.ts`, S3-05), creates the
 * session, applies `start` at `clock.now()` and resolves with the running session. Plan errors
 * (`routines.notFound`, `routines.notReady`, storage) pass through and nothing starts; while
 * another session is active (not disposed) → `workout.alreadyRunning` (A2). Never rejects.
 *
 * Phase 2 (core-dev, test-first): `createStartWorkout(deps: StartWorkoutDependencies):
 * StartWorkout` in this file; the use case holds the one active session (no global).
 */
export type StartWorkout = (
  routineId: RoutineId,
) => Promise<Result<WorkoutSession, StartWorkoutError>>;

export const StartWorkoutToken = createToken<StartWorkout>('workout.StartWorkout');

export interface StartWorkoutDependencies extends WorkoutSessionDependencies {
  readonly getWorkoutPlan: GetWorkoutPlan;
}
