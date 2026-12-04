import type { Block, Routine } from '@modules/routines/domain/routine';
import type { TemplateExerciseSlot } from '@modules/routines/domain/routine-templates';

import { exerciseIdOf } from './exercise.builder';
import { aRoutine } from './routine.builder';

/** One exercise chosen for a template's exercise field, optionally with a reps target (EMOM). */
export const aSlot = (exerciseId: string, reps?: number): TemplateExerciseSlot =>
  Object.freeze(
    reps === undefined
      ? { exerciseId: exerciseIdOf(exerciseId) }
      : { exerciseId: exerciseIdOf(exerciseId), reps },
  );

/** A named routine whose only top-level node is `block` (to validate and flatten a template). */
export const aRoutineWithOnly = (block: Block): Routine => {
  const routine = aRoutine().named('Template check').with().build();
  return { ...routine, root: { ...routine.root, children: [block] } };
};
