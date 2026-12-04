import { useCallback, useState } from 'react';

import { useDependency } from '@core/presentation';
import type { ExerciseId } from '@shared/domain/ids';

import type { BlockId, Routine } from '../domain/routine';
import { CreateExerciseStepToken } from '../application/create-exercise-step';
import { RoutineNodeFactoryToken } from '../application/routine-editing';

import { routineErrorMessage } from './routine-error-texts';
import { useRoutineCheck, type RoutineReadinessView } from './use-routine-check';
import { useRoutineSave, type RoutineSaving } from './use-routine-save';
import { useRoutineTree, type RoutineTree } from './use-routine-tree';

export interface RoutineEditor {
  readonly tree: RoutineTree;
  readonly readiness: RoutineReadinessView;
  readonly saving: RoutineSaving;
  /** Adds a step for a picked exercise (`CreateExerciseStep` + `addNode`, S2-18, S2-21). */
  readonly addExercise: (parentId: BlockId, exerciseId: ExerciseId) => Promise<void>;
  readonly addExerciseError: string | null;
}

/**
 * View model (MVVM) of the routine editor (S2-17 to S2-21, ADR-005 §6): the in-memory routine and
 * its edits, its readiness from `CheckRoutine`, and Save. Screens render it and call its actions.
 */
export function useRoutineEditor(initial: Routine): RoutineEditor {
  const factory = useDependency(RoutineNodeFactoryToken);
  const createExerciseStep = useDependency(CreateExerciseStepToken);
  const tree = useRoutineTree(initial, factory);
  const readiness = useRoutineCheck(tree.routine);
  const saving = useRoutineSave(tree.routine, tree.markSaved);
  const [addExerciseError, setAddExerciseError] = useState<string | null>(null);
  const { insertNode } = tree;

  const addExercise = useCallback(
    async (parentId: BlockId, exerciseId: ExerciseId) => {
      const created = await createExerciseStep(exerciseId);
      setAddExerciseError(created.ok ? null : routineErrorMessage(created.error));
      if (created.ok) insertNode(parentId, created.value);
    },
    [createExerciseStep, insertNode],
  );

  return { tree, readiness, saving, addExercise, addExerciseError };
}
