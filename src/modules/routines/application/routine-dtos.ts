import type { ExerciseReference } from '@modules/exercises';
import type { ExerciseId, RoutineId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';

import type { DurationEstimate } from '../domain/duration-estimate';
import type { Routine } from '../domain/routine';
import type { RoutineIssue } from '../domain/routine-readiness';
import type { PlannedRest, PlannedWork, StepList } from '../domain/step-list';

/**
 * Data the routines use cases exchange with presentation (S2-11, S2-13, S2-16, S2-23). The editor
 * itself holds the domain `Routine` and edits it with the domain functions (S2-05); these DTOs
 * carry what needs I/O (exercises, storage) or derived views (readiness, preview). UI strings
 * ("Untitled routine", "about 7 min 48 s", "(deleted)") are presentation's job.
 */

/** An exercise a routine refers to, resolved through the exercises public API (S2-12). */
export type RoutineExercise =
  | ({ readonly status: 'available' } & ExerciseReference)
  /** No exercise with this id exists (corrupt data, a future import): counted as a problem. */
  | { readonly status: 'unknown'; readonly id: ExerciseId };

/** Every exercise id referenced by the routine → its resolution (each looked up once). */
export type RoutineExercises = ReadonlyMap<ExerciseId, RoutineExercise>;

/** Readiness of a routine being edited or saved (S2-13); the editor header and problem list. */
export type RoutineCheck =
  | {
      readonly status: 'ready';
      readonly estimate: DurationEstimate;
      readonly exercises: RoutineExercises;
    }
  | {
      readonly status: 'draft';
      readonly issues: readonly RoutineIssue[];
      readonly exercises: RoutineExercises;
    };

/** One numbered row of the preview (S2-23); `number` is 1-based. */
export type PreviewStep =
  | (PlannedWork & {
      readonly number: number;
      readonly exercise: Extract<RoutineExercise, { status: 'available' }>;
    })
  | (PlannedRest & { readonly number: number });

/** The live preview (S2-23, A7): the step list only for a Ready routine. */
export type RoutinePreview =
  | {
      readonly status: 'ready';
      readonly estimate: DurationEstimate;
      readonly steps: readonly PreviewStep[];
    }
  | { readonly status: 'draft'; readonly issues: readonly RoutineIssue[] };

/** Status column of the routines list (S2-16). */
export type RoutineListStatus =
  | { readonly status: 'ready'; readonly estimate: DurationEstimate }
  | { readonly status: 'draft'; readonly problemCount: number };

/** One row of the routines list (S2-11, S2-16), newest first. */
export interface RoutineListItem {
  readonly id: RoutineId;
  /** As stored; `''` → presentation shows "Untitled routine". */
  readonly name: string;
  readonly readiness: RoutineListStatus;
  /** Number of exercise steps in the tree (not multiplied by rounds). */
  readonly exerciseCount: number;
  readonly updatedAt: Instant;
}

/** What `SaveRoutine` returns: the routine as stored (name normalised) and its readiness. */
export interface SaveRoutineResult {
  readonly routine: Routine;
  readonly check: RoutineCheck;
}

/**
 * What `GetWorkoutPlan` returns for a Ready routine (S3-03, ADR-006 §T8): the routine as stored
 * (snapshot for the workout record), its step list from the one `flattenRoutine` (through
 * `inspectRoutine`, no second traversal) and every referenced exercise, resolved once. Readiness
 * guarantees that every work step's exercise is in `exercises` (archived ones included, D2).
 */
export interface WorkoutPlan {
  readonly routine: Routine;
  readonly steps: StepList;
  readonly exercises: ReadonlyMap<ExerciseId, ExerciseReference>;
}
