import { createToken } from '@shared/application/di/token';
import { ok, type Result } from '@shared/domain/result';

import { checkNoUnfinishedWorkout } from '../unfinished-workout-guard';
import type { StartRefusedError } from '../workout-errors';
import type { WorkoutSlot } from '../workout-slot';

import {
  createQuickWorkoutSession,
  type QuickWorkoutSessionDependencies,
} from './create-quick-workout-session';

import type { QuickWorkoutSession } from './quick-workout-session';

/**
 * Use case (S4-15, Q2): starts an empty quick workout, writes its journal header and takes the
 * one-workout slot shared with `StartWorkout` and `ResumeWorkout` (A2). Refuses with
 * `workout.unfinishedWorkout` while a journal exists (R2). Never rejects.
 */
export type StartQuickWorkout = () => Promise<Result<QuickWorkoutSession, StartRefusedError>>;

export const StartQuickWorkoutToken = createToken<StartQuickWorkout>('workout.StartQuickWorkout');

export interface StartQuickWorkoutDependencies extends QuickWorkoutSessionDependencies {
  readonly slot: WorkoutSlot;
}

export function createStartQuickWorkout(deps: StartQuickWorkoutDependencies): StartQuickWorkout {
  return () =>
    deps.slot.take(async ({ previousDisposal, onDispose }) => {
      const unfinished = checkNoUnfinishedWorkout(deps.journal);
      if (!unfinished.ok) return unfinished;
      await previousDisposal;
      return ok(createQuickWorkoutSession(deps, { restored: null, onDispose }));
    });
}
