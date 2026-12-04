import { createContext, useContext } from 'react';

import type { UnitPreferences } from '@modules/settings';

import type { ExerciseStepId } from '../domain/routine';
import type { LocatedNode } from '../domain/routine-iterator';
import type { RoutineIssue } from '../domain/routine-readiness';
import type { NodePath } from '../domain/validate-routine';
import type { RoutineExercises } from '../application/routine-dtos';

import type { LocatedBlock } from './editor-rows';
import type { RoutineTree } from './use-routine-tree';

/** What every editor row needs: the view model's actions and the data rows display. */
export interface RoutineEditorRowContext {
  readonly tree: RoutineTree;
  readonly exercises: RoutineExercises;
  readonly units: UnitPreferences;
  readonly issuesAt: (path: NodePath) => readonly RoutineIssue[];
  readonly openAddMenu: (block: LocatedBlock) => void;
  readonly openMoveTo: (located: LocatedNode) => void;
  readonly requestRemove: (located: LocatedNode) => void;
  readonly pickExerciseFor: (stepId: ExerciseStepId) => void;
  /** Pressing a drag handle: an expanded block is collapsed first, so it moves as one row. */
  readonly prepareDrag: (located: LocatedNode) => void;
  /** Releasing a handle without dragging: undo `prepareDrag`. */
  readonly cancelDrag: () => void;
}

const EditorRowContext = createContext<RoutineEditorRowContext | null>(null);

export const RoutineEditorRowProvider = EditorRowContext.Provider;

export function useEditorRowContext(): RoutineEditorRowContext {
  const context = useContext(EditorRowContext);
  if (context === null) {
    throw new Error('Editor rows must be rendered inside the routine editor.');
  }
  return context;
}
