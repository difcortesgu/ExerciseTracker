import type { GetExerciseReferences } from '@modules/exercises';
import type { ExerciseId } from '@shared/domain/ids';
import { map, type Result } from '@shared/domain/result';

import { estimateDuration, type DurationEstimate } from '../domain/duration-estimate';
import { flattenRoutine } from '../domain/flatten-routine';
import type { Routine } from '../domain/routine';
import { exerciseIdsOf } from '../domain/routine-iterator';
import { checkReadiness, type RoutineIssue } from '../domain/routine-readiness';
import type { PlannedStep, StepList } from '../domain/step-list';

import type { PreviewStep, RoutineCheck, RoutineExercise, RoutineExercises } from './routine-dtos';
import type { RoutineExercisesError } from './routine-errors';

/**
 * The one application helper behind `CheckRoutine`, `PreviewRoutine`, `SaveRoutine` and
 * `ListRoutines` (no second copy): resolve the referenced exercises with **one** lookup, then the
 * domain readiness, flatten and estimate. No tree walking happens here; the domain does it.
 */

/** Every distinct exercise of `routines`, looked up once; ids that do not exist are `unknown`. */
export async function resolveExercises(
  getExerciseReferences: GetExerciseReferences,
  routines: readonly Routine[],
): Promise<Result<RoutineExercises, RoutineExercisesError>> {
  const ids = [...new Set(routines.flatMap((routine) => [...exerciseIdsOf(routine)]))];
  return map(await getExerciseReferences(ids), (found) => {
    const resolved = new Map<ExerciseId, RoutineExercise>();
    ids.forEach((id) => {
      const reference = found.get(id);
      resolved.set(
        id,
        Object.freeze(
          reference === undefined
            ? { status: 'unknown', id }
            : { status: 'available', ...reference },
        ),
      );
    });
    return resolved;
  });
}

export type RoutineInspection =
  | { readonly status: 'ready'; readonly steps: StepList; readonly estimate: DurationEstimate }
  | { readonly status: 'draft'; readonly issues: readonly RoutineIssue[] };

const knownIds = (exercises: RoutineExercises): ReadonlySet<ExerciseId> =>
  new Set(
    [...exercises.values()].filter(({ status }) => status === 'available').map(({ id }) => id),
  );

/** Readiness, plus the step list and estimate of a Ready routine (shared flatten + estimate). */
export function inspectRoutine(routine: Routine, exercises: RoutineExercises): RoutineInspection {
  const readiness = checkReadiness(routine, knownIds(exercises));
  if (readiness.status === 'draft') return readiness;
  const steps = flattenRoutine(readiness.routine);
  return Object.freeze({ status: 'ready', steps, estimate: estimateDuration(steps) });
}

/** The editor header's check: readiness and the resolved exercises (S2-13). */
export function routineCheckOf(routine: Routine, exercises: RoutineExercises): RoutineCheck {
  const inspection = inspectRoutine(routine, exercises);
  return Object.freeze(
    inspection.status === 'ready'
      ? { status: 'ready', estimate: inspection.estimate, exercises }
      : { status: 'draft', issues: inspection.issues, exercises },
  );
}

function previewStep(step: PlannedStep, number: number, exercises: RoutineExercises): PreviewStep {
  if (step.kind === 'rest') return Object.freeze({ ...step, number });
  const exercise = exercises.get(step.exerciseId);
  if (exercise?.status !== 'available') {
    throw new Error(`A ready routine refers to the unresolved exercise "${step.exerciseId}".`);
  }
  return Object.freeze({ ...step, number, exercise });
}

/**
 * The preview rows (S2-23): numbered from 1, work steps with their exercise. Requires every work
 * step's exercise to be available, which readiness guarantees; anything else is a programmer error.
 */
export function numberedPreviewSteps(
  steps: StepList,
  exercises: RoutineExercises,
): readonly PreviewStep[] {
  return Object.freeze(steps.map((step, index) => previewStep(step, index + 1, exercises)));
}
