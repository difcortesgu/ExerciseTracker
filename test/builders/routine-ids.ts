import {
  parseBlockId,
  parseExerciseStepId,
  parseRestStepId,
  type BlockId,
  type ExerciseStepId,
  type RestStepId,
} from '@modules/routines/domain/routine';
import { parseRoutineId, type RoutineId } from '@shared/domain/ids';

import { unwrap } from '../support/unwrap';

/** Branded routine ids for tests, created through the domain parse functions (no casts). */
export const routineIdOf = (raw: string): RoutineId => unwrap(parseRoutineId(raw));
export const blockIdOf = (raw: string): BlockId => unwrap(parseBlockId(raw));
export const exerciseStepIdOf = (raw: string): ExerciseStepId => unwrap(parseExerciseStepId(raw));
export const restStepIdOf = (raw: string): RestStepId => unwrap(parseRestStepId(raw));
