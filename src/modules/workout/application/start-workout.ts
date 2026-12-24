import type { GetWorkoutPlan } from '@modules/routines';
import { createToken } from '@shared/application/di/token';
import type { RoutineId } from '@shared/domain/ids';
import { ok, type Result } from '@shared/domain/result';

import { createWorkoutSession } from './session/create-workout-session';
import { planToTimeline } from './plan-to-timeline';
import { prepareCueOutputs } from './cues/prepare-cue-outputs';
import type { WorkoutSessionDependencies, WorkoutSession } from './session/workout-session';
import type { LastSessionLookup } from './ports/last-session-lookup';
import { readBackgroundCues } from './session/background-cues';
import { loadLastSession } from './session/load-last-session';
import { checkNoUnfinishedWorkout } from './unfinished-workout-guard';
import type { StartWorkoutError } from './workout-errors';
import type { WorkoutSlot } from './workout-slot';

/**
 * Use case: start a workout of a Ready routine (S3-11, S3-16). Loads the plan (`GetWorkoutPlan`,
 * routines public API), maps it 1:1 into the timeline (`plan-to-timeline.ts`, S3-05), creates the
 * session, applies `start` at `clock.now()` and resolves with the running session. Plan errors
 * (`routines.notFound`, `routines.notReady`, storage) pass through and nothing starts; while
 * another session is active (not disposed) → `workout.alreadyRunning` (A2); while a journal of an
 * unfinished workout exists → `workout.unfinishedWorkout` (R2). Never rejects.
 *
 * Built by `createStartWorkout(deps)` (below); the slot is taken before the first `await`, so two
 * starts in flight cannot both run.
 */
export type StartWorkout = (
  routineId: RoutineId,
) => Promise<Result<WorkoutSession, StartWorkoutError>>;

export const StartWorkoutToken = createToken<StartWorkout>('workout.StartWorkout');

export interface StartWorkoutDependencies extends WorkoutSessionDependencies {
  readonly getWorkoutPlan: GetWorkoutPlan;
  /** The one-workout slot shared with `StartQuickWorkout` and `ResumeWorkout` (A2). */
  readonly slot: WorkoutSlot;
  /** The saved logs for `LastSessionPrefill` (S4-10; history's `FindLastSessionLogs`). */
  readonly lastSessionLookup: LastSessionLookup;
}

/**
 * **Factory** of the `StartWorkout` use case (S3-11, A2): takes the shared one-workout slot (a
 * failed plan frees it again), and prepares the shared cue outputs only after the previous
 * session's disposal deliveries have settled (ADR-006 D7, M1).
 */
export function createStartWorkout(deps: StartWorkoutDependencies): StartWorkout {
  return (routineId) =>
    deps.slot.take(async ({ previousDisposal, onDispose }): ReturnType<StartWorkout> => {
      const unfinished = checkNoUnfinishedWorkout(deps.journal);
      if (!unfinished.ok) return unfinished;
      const plan = await deps.getWorkoutPlan(routineId);
      if (!plan.ok) return plan;
      const timeline = planToTimeline(plan.value);
      const lastSession = await loadLastSession(
        deps.lastSessionLookup,
        deps.logger,
        routineId,
        timeline,
      );
      await previousDisposal;
      const notices = await prepareCueOutputs(
        deps.audioCuePlayer,
        deps.speechSynthesizer,
        deps.logger,
      );
      return ok(
        createWorkoutSession(deps, {
          routine: { id: plan.value.routine.id, name: plan.value.routine.name },
          timeline,
          lastSession,
          notices,
          backgroundCues: await readBackgroundCues(deps.getLockScreenCues),
          restored: null,
          onDispose,
        }),
      );
    });
}
