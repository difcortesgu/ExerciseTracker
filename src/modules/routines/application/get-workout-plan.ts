import type { GetExerciseReferences } from '@modules/exercises';
import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { RoutineId } from '@shared/domain/ids';
import type { Result } from '@shared/domain/result';

import type { WorkoutPlan } from './routine-dtos';
import type { GetWorkoutPlanError } from './routine-errors';
import type { RoutineReader } from './routine-repository';

/**
 * Use case (public, for `workout`): the plan of a saved Ready routine (S3-03, ADR-005 §1,
 * ADR-006 §T8) — the routine snapshot, its step list and its exercises. Reuses
 * `routine-inspection.ts` (`resolveExercises` + `inspectRoutine`) exactly as the preview does, so
 * preview and player cannot disagree. Unknown id → `routines.notFound` (logged at `info`); Draft →
 * `routines.notReady` with the issues; storage or exercise lookup failure → that `err`, logged.
 * Never rejects.
 *
 * Phase 2 (core-dev, test-first): `createGetWorkoutPlan(deps: GetWorkoutPlanDependencies):
 * GetWorkoutPlan` in this file.
 */
export type GetWorkoutPlan = (
  routineId: RoutineId,
) => Promise<Result<WorkoutPlan, GetWorkoutPlanError>>;

export const GetWorkoutPlanToken = createToken<GetWorkoutPlan>('routines.GetWorkoutPlan');

export interface GetWorkoutPlanDependencies {
  readonly reader: RoutineReader;
  readonly getExerciseReferences: GetExerciseReferences;
  readonly logger: Logger;
}
