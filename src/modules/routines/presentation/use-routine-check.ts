import { useCallback } from 'react';

import { useDependency } from '@core/presentation';
import { useDebouncedValue, useResultLoader, type LoadState } from '@shared/ui';

import type { Routine } from '../domain/routine';
import { CheckRoutineToken } from '../application/check-routine';
import type { RoutineCheck, RoutineExercises } from '../application/routine-dtos';
import type { RoutineExercisesError } from '../application/routine-errors';

/** Typing pause before the routine is checked again (the header stays responsive). */
export const CHECK_DEBOUNCE_MS = 300;

const NO_EXERCISES: RoutineExercises = new Map();

export interface RoutineReadinessView {
  /** Ready with the estimate, or Draft with its issues (S2-13); the last answer stays while rechecking. */
  readonly check: LoadState<RoutineCheck, RoutineExercisesError>;
  /** The exercises the routine refers to (names, tracked metrics, custom/archived/unknown). */
  readonly exercises: RoutineExercises;
  readonly retry: () => void;
}

/** Readiness of the routine being edited, from `CheckRoutine` after edits (debounced, never writes). */
export function useRoutineCheck(routine: Routine): RoutineReadinessView {
  const checkRoutine = useDependency(CheckRoutineToken);
  const settled = useDebouncedValue(routine, CHECK_DEBOUNCE_MS);
  const { state, reload } = useResultLoader(
    useCallback(() => checkRoutine(settled), [checkRoutine, settled]),
  );
  return {
    check: state,
    exercises: state.status === 'loaded' ? state.value.exercises : NO_EXERCISES,
    retry: reload,
  };
}
