import { createToken } from '@shared/application/di/token';

import type { Routine } from '../domain/routine';
import type { RoutineNodeFactory } from '../domain/routine-node-factory';

/**
 * Use case: a new, **unsaved** routine (S2-11, decision Q6): new id, empty name and notes, empty
 * root. Nothing is written until `SaveRoutine`.
 *
 * Phase 2 (core-dev): `createCreateRoutine(deps: { nodeFactory: RoutineNodeFactory }): CreateRoutine`.
 */
export type CreateRoutine = () => Routine;

export const CreateRoutineToken = createToken<CreateRoutine>('routines.CreateRoutine');

export interface CreateRoutineDependencies {
  readonly nodeFactory: RoutineNodeFactory;
}

export function createCreateRoutine(deps: CreateRoutineDependencies): CreateRoutine {
  return () => deps.nodeFactory.routine();
}
