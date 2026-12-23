import type { WorkoutPlan } from '@modules/routines/application/routine-dtos';
import type { GetWorkoutPlanError } from '@modules/routines/application/routine-errors';
import type { GetWorkoutPlan } from '@modules/routines/application/get-workout-plan';
import { routineNotFound } from '@modules/routines/application/routine-use-case-support';
import type { RoutineId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

/**
 * Stub of the routines `GetWorkoutPlan` use case (S3-03) for `StartWorkout` and the Workout tab:
 * answers the arranged plan of a routine id, `routines.notFound` for any other id (like the real
 * one), or the arranged error for every id; records the ids of every call.
 */
export class FakeGetWorkoutPlan {
  private readonly plans = new Map<RoutineId, WorkoutPlan>();
  private failure: GetWorkoutPlanError | null = null;
  private recordedCalls: readonly RoutineId[] = Object.freeze([]);

  constructor(plans: readonly WorkoutPlan[] = []) {
    plans.forEach((plan) => this.plans.set(plan.routine.id, plan));
  }

  readonly getWorkoutPlan: GetWorkoutPlan = (routineId) => {
    this.recordedCalls = Object.freeze([...this.recordedCalls, routineId]);
    return Promise.resolve(this.answer(routineId));
  };

  get calls(): readonly RoutineId[] {
    return this.recordedCalls;
  }

  failWith(error: GetWorkoutPlanError): this {
    this.failure = error;
    return this;
  }

  private answer(routineId: RoutineId): Result<WorkoutPlan, GetWorkoutPlanError> {
    if (this.failure !== null) return err(this.failure);
    const plan = this.plans.get(routineId);
    return plan === undefined ? err(routineNotFound(routineId)) : ok(plan);
  }
}
