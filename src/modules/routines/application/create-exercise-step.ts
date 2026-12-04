import { createToken } from '@shared/application/di/token';
import type { ExerciseId } from '@shared/domain/ids';
import type { GetExerciseReferences } from '@modules/exercises';
import type { Logger } from '@shared/application/logger';
import { domainError } from '@shared/domain/domain-error';
import { andThen, err, ok, type Result } from '@shared/domain/result';

import type { RoutineNodeFactory } from '../domain/routine-node-factory';
import { UNKNOWN_EXERCISE_MESSAGE } from '../domain/routine-readiness';

import type { ExerciseStep } from '../domain/routine';

import type { CreateExerciseStepError } from './routine-errors';
import { logged } from './routine-use-case-support';

/**
 * Use case: a new exercise step for an exercise picked in the picker (S2-04, S2-18, S2-21): looks
 * up its tracked metrics (exercises public API) and builds the step with the node factory's default
 * mode. The editor then adds it with the domain `addNode`. An id that does not exist →
 * `routines.unknownExercise`. Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createCreateExerciseStep(deps: { getExerciseReferences: GetExerciseReferences;
 * nodeFactory: RoutineNodeFactory; logger: Logger }): CreateExerciseStep`.
 */
export type CreateExerciseStep = (
  exerciseId: ExerciseId,
) => Promise<Result<ExerciseStep, CreateExerciseStepError>>;

export const CreateExerciseStepToken = createToken<CreateExerciseStep>(
  'routines.CreateExerciseStep',
);

export interface CreateExerciseStepDependencies {
  readonly getExerciseReferences: GetExerciseReferences;
  readonly nodeFactory: RoutineNodeFactory;
  readonly logger: Logger;
}

export function createCreateExerciseStep(deps: CreateExerciseStepDependencies): CreateExerciseStep {
  return async (exerciseId) => {
    const found = await deps.getExerciseReferences([exerciseId]);
    const outcome = andThen(found, (references): Result<ExerciseStep, CreateExerciseStepError> => {
      const reference = references.get(exerciseId);
      return reference === undefined
        ? err(domainError('routines.unknownExercise', UNKNOWN_EXERCISE_MESSAGE, { exerciseId }))
        : ok(deps.nodeFactory.exerciseStep(exerciseId, reference.trackedMetrics));
    });
    return logged(deps.logger, 'The exercise could not be added.', outcome);
  };
}
