import { useCallback } from 'react';

import { useDependency } from '@core/presentation';
import { useResultLoader, type LoadState } from '@shared/ui';

import type { Routine } from '../domain/routine';
import { PreviewRoutineToken } from '../application/preview-routine';
import type { RoutinePreview } from '../application/routine-dtos';
import type { RoutineExercisesError } from '../application/routine-errors';

export interface RoutinePreviewView {
  readonly preview: LoadState<RoutinePreview, RoutineExercisesError>;
  readonly retry: () => void;
}

/**
 * The live preview of the routine being edited (S2-13, S2-23): asked from `PreviewRoutine` for the
 * current, unsaved routine whenever it changes. Never writes; no counting or flattening here.
 */
export function useRoutinePreview(routine: Routine): RoutinePreviewView {
  const previewRoutine = useDependency(PreviewRoutineToken);
  const { state, reload } = useResultLoader(
    useCallback(() => previewRoutine(routine), [previewRoutine, routine]),
  );
  return { preview: state, retry: reload };
}
