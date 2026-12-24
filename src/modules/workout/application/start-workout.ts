import type { GetWorkoutPlan } from '@modules/routines';
import { createToken } from '@shared/application/di/token';
import type { RoutineId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

import { createWorkoutSession } from './session/create-workout-session';
import { planToTimeline } from './plan-to-timeline';
import { prepareCueOutputs } from './cues/prepare-cue-outputs';
import type { WorkoutSessionDependencies, WorkoutSession } from './session/workout-session';
import { workoutAlreadyRunning, type StartWorkoutError } from './workout-errors';

/**
 * Use case: start a workout of a Ready routine (S3-11, S3-16). Loads the plan (`GetWorkoutPlan`,
 * routines public API), maps it 1:1 into the timeline (`plan-to-timeline.ts`, S3-05), creates the
 * session, applies `start` at `clock.now()` and resolves with the running session. Plan errors
 * (`routines.notFound`, `routines.notReady`, storage) pass through and nothing starts; while
 * another session is active (not disposed) → `workout.alreadyRunning` (A2). Never rejects.
 *
 * Built by `createStartWorkout(deps)` (below); the use case holds the one active session (no
 * global): the slot is taken before the first `await`, so two starts in flight cannot both run.
 */
export type StartWorkout = (
  routineId: RoutineId,
) => Promise<Result<WorkoutSession, StartWorkoutError>>;

export const StartWorkoutToken = createToken<StartWorkout>('workout.StartWorkout');

export interface StartWorkoutDependencies extends WorkoutSessionDependencies {
  readonly getWorkoutPlan: GetWorkoutPlan;
}

/**
 * **Factory** of the `StartWorkout` use case (S3-11, A2). A start requested while another is still
 * in flight waits until that one has settled (and its caller has reacted), then checks the slot:
 * so a React StrictMode remount, whose first start is disposed on arrival, still starts.
 * Disposing frees the slot at once, but a new start prepares the shared cue outputs only after
 * the previous session's disposal deliveries have settled (ADR-006 D7, M1).
 */
export function createStartWorkout(deps: StartWorkoutDependencies): StartWorkout {
  let slot: 'free' | 'taken' = 'free';
  let inFlight: ReturnType<StartWorkout> | null = null;
  let previousDisposal: Promise<void> = Promise.resolve();
  const release = () => {
    slot = 'free';
  };
  const onDispose = (settled: Promise<void>) => {
    previousDisposal = settled;
    release();
  };

  const attempt = async (
    routineId: RoutineId,
  ): Promise<Result<WorkoutSession, StartWorkoutError>> => {
    const plan = await deps.getWorkoutPlan(routineId);
    if (!plan.ok) {
      release();
      return plan;
    }
    await previousDisposal;
    const notices = await prepareCueOutputs(
      deps.audioCuePlayer,
      deps.speechSynthesizer,
      deps.logger,
    );
    return ok(
      createWorkoutSession(deps, {
        routine: { id: plan.value.routine.id, name: plan.value.routine.name },
        timeline: planToTimeline(plan.value),
        notices,
        backgroundCues: 'off',
        onDispose,
      }),
    );
  };

  // Not `async`: the caller gets the very promise in flight, so its reactions (e.g. disposing on
  // arrival) run before a waiting start re-checks the slot.
  const startWorkout: StartWorkout = (routineId) => {
    if (inFlight !== null) return inFlight.then(() => startWorkout(routineId));
    if (slot === 'taken') return Promise.resolve(err(workoutAlreadyRunning()));
    slot = 'taken';
    const started = attempt(routineId);
    inFlight = started;
    void started.then(() => {
      inFlight = null;
    });
    return started;
  };
  return startWorkout;
}
