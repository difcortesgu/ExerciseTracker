import { createToken } from '@shared/application/di/token';
import type { GetExerciseReferences } from '@modules/exercises';
import type { Clock } from '@shared/application/clock';
import type { Logger } from '@shared/application/logger';
import { map, type Result } from '@shared/domain/result';

import { normaliseRoutineDetails } from '../domain/routine-details';

import type { Routine } from '../domain/routine';

import type { SaveRoutineResult } from './routine-dtos';
import type { SaveRoutineError } from './routine-errors';
import { resolveExercises, routineCheckOf } from './routine-inspection';
import type { RoutineWriter } from './routine-repository';
import { logged } from './routine-use-case-support';

/**
 * Use case: store any routine, draft or ready (S2-11, decision Q6). Order: `normaliseRoutineDetails`
 * (`routines.invalidDetails` → nothing stored), resolve the exercises and check readiness (an
 * exercises failure → nothing stored), then `writer.save(routine, clock.now())`. Returns the stored
 * routine (normalised name) and its `RoutineCheck`. Never rejects; failures are logged.
 *
 * Phase 2 (core-dev): `createSaveRoutine(deps: { writer: RoutineWriter; getExerciseReferences:
 * GetExerciseReferences; clock: Clock; logger: Logger }): SaveRoutine`.
 */
export type SaveRoutine = (
  routine: Routine,
) => Promise<Result<SaveRoutineResult, SaveRoutineError>>;

export const SaveRoutineToken = createToken<SaveRoutine>('routines.SaveRoutine');

export interface SaveRoutineDependencies {
  readonly writer: RoutineWriter;
  readonly getExerciseReferences: GetExerciseReferences;
  readonly clock: Clock;
  readonly logger: Logger;
}

async function save(
  deps: SaveRoutineDependencies,
  input: Routine,
): Promise<Result<SaveRoutineResult, SaveRoutineError>> {
  const normalised = normaliseRoutineDetails(input);
  if (!normalised.ok) return normalised;
  const routine = normalised.value;
  const exercises = await resolveExercises(deps.getExerciseReferences, [routine]);
  if (!exercises.ok) return exercises;
  const check = routineCheckOf(routine, exercises.value);
  return map(await deps.writer.save(routine, deps.clock.now()), () =>
    Object.freeze({ routine, check }),
  );
}

export function createSaveRoutine(deps: SaveRoutineDependencies): SaveRoutine {
  return async (routine) =>
    logged(deps.logger, 'The routine could not be saved.', await save(deps, routine));
}
