import { useCallback, useState, useSyncExternalStore } from 'react';

import { useDependency } from '@core/presentation';
import { GetExerciseReferencesToken, type ExerciseListItem } from '@modules/exercises';
import { useUnitPreferences, type UnitPreferences } from '@modules/settings';
import type { ExerciseId } from '@shared/domain/ids';

import type {
  QuickExerciseEntry,
  QuickWorkoutSession,
  QuickWorkoutSnapshot,
} from '../application/quick/quick-workout-session';
import type { SetLogValues } from '../domain/set-log';

import type { SetLogSaveOutcome } from './use-set-log-form';

const ADD_FAILED = 'That exercise could not be added. Try again.';

/** The sheet over the quick workout: a new set of an exercise, or a correction of a logged one. */
export type QuickSheet =
  | { readonly kind: 'new'; readonly exerciseId: ExerciseId }
  | { readonly kind: 'edit'; readonly exerciseId: ExerciseId; readonly stepIndex: number };

export interface QuickWorkoutPlayer {
  readonly snapshot: QuickWorkoutSnapshot;
  readonly units: UnitPreferences;
  readonly sheet: QuickSheet | null;
  readonly openNewSet: (exerciseId: ExerciseId) => void;
  readonly openEdit: (exerciseId: ExerciseId, stepIndex: number) => void;
  readonly closeSheet: () => void;
  /** Stores the sheet's values: a new set or the correction of a logged one. */
  readonly saveSheet: (values: SetLogValues) => SetLogSaveOutcome;
  /** `QuickWorkoutSession.addExercise` for a library pick; sets `addFailure` if it cannot. */
  readonly addExercise: (item: ExerciseListItem) => Promise<void>;
  readonly addFailure: string | null;
  readonly finish: () => void;
  readonly endWorkout: () => void;
  readonly retrySave: () => void;
  readonly loggedSetCount: number;
  /** The entry the sheet works on, if any. */
  readonly sheetEntry: QuickExerciseEntry | null;
}

/**
 * View model (MVVM) of a running quick workout (S4-18) over the `QuickWorkoutSession` interface:
 * the snapshot through `useSyncExternalStore`, exercises picked from the library resolved to their
 * tracked metrics through `GetExerciseReferences`, set values stored by the session (its
 * validation, no rule here).
 */
export function useQuickWorkoutPlayer(session: QuickWorkoutSession): QuickWorkoutPlayer {
  const subscribe = useCallback((listener: () => void) => session.subscribe(listener), [session]);
  const getSnapshot = useCallback(() => session.snapshot(), [session]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  const { units } = useUnitPreferences();
  const getExerciseReferences = useDependency(GetExerciseReferencesToken);
  const [sheet, setSheet] = useState<QuickSheet | null>(null);
  const [addFailure, setAddFailure] = useState<string | null>(null);

  const saveSheet = useCallback(
    (values: SetLogValues): SetLogSaveOutcome => {
      if (sheet === null) return { ok: true, value: undefined };
      return sheet.kind === 'new'
        ? session.logSet(sheet.exerciseId, values)
        : session.editSet(sheet.stepIndex, values);
    },
    [session, sheet],
  );

  const addExercise = useCallback(
    async (item: ExerciseListItem) => {
      const references = await getExerciseReferences([item.id]);
      const reference = references.ok ? references.value.get(item.id) : undefined;
      const added =
        reference === undefined
          ? null
          : session.addExercise({
              id: reference.id,
              name: reference.name,
              trackedMetrics: reference.trackedMetrics,
            });
      setAddFailure(added?.ok ? null : ADD_FAILED);
    },
    [getExerciseReferences, session],
  );

  return {
    snapshot,
    units,
    sheet,
    sheetEntry: snapshot.exercises.find((entry) => entry.exercise.id === sheet?.exerciseId) ?? null,
    openNewSet: (exerciseId) => setSheet({ kind: 'new', exerciseId }),
    openEdit: (exerciseId, stepIndex) => setSheet({ kind: 'edit', exerciseId, stepIndex }),
    closeSheet: () => setSheet(null),
    saveSheet,
    addExercise,
    addFailure,
    finish: () => void session.finish('completed'),
    endWorkout: () => void session.finish('ended'),
    retrySave: () => session.retrySave(),
    loggedSetCount: snapshot.exercises.reduce(
      (count, { sets }) => count + sets.filter(({ status }) => status === 'completed').length,
      0,
    ),
  };
}
