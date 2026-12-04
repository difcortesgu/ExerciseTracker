import type { ExerciseReference } from '@modules/exercises/application/exercise-dtos';
import type {
  PreviewStep,
  RoutineCheck,
  RoutineExercise,
  RoutineListItem,
  RoutinePreview,
} from '@modules/routines/application/routine-dtos';
import type { DurationEstimate } from '@modules/routines/domain/duration-estimate';
import type { RoutineIssue } from '@modules/routines/domain/routine-readiness';
import type { RestOrigin, RoundPosition } from '@modules/routines/domain/step-list';
import { validateRoutine } from '@modules/routines/domain/validate-routine';
import { addDurations, type Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import type { TrackedMetric } from '@shared/domain/tracked-metric';

import { unwrap, unwrapErr } from '../support/unwrap';

import { nextId, seconds } from './builder-support';
import { exerciseIdOf } from './exercise.builder';
import { exerciseStepIdOf, restStepIdOf, routineIdOf } from './routine-ids';
import { aBlock, aRoutine } from './routine.builder';

/**
 * Builders of the routines DTOs presentation receives (Sprint 2): exercise references, readiness,
 * preview and list rows. Defaults follow the demo routine (S2-24: "Pushups", about 7 min 48 s).
 * Issues come from the real `validateRoutine`, so their messages are the domain's.
 */

/** 2026-01-01T00:00:00.000Z, the `FakeClock` default. */
const DEFAULT_UPDATED_AT = 1_767_225_600_000;

export class ExerciseReferenceBuilder {
  constructor(private readonly fields: ExerciseReference) {}

  withId(id: string): ExerciseReferenceBuilder {
    return new ExerciseReferenceBuilder({ ...this.fields, id: exerciseIdOf(id) });
  }

  named(name: string): ExerciseReferenceBuilder {
    return new ExerciseReferenceBuilder({ ...this.fields, name });
  }

  tracking(...trackedMetrics: readonly TrackedMetric[]): ExerciseReferenceBuilder {
    return new ExerciseReferenceBuilder({
      ...this.fields,
      trackedMetrics: Object.freeze(trackedMetrics),
    });
  }

  custom(): ExerciseReferenceBuilder {
    return new ExerciseReferenceBuilder({ ...this.fields, isCustom: true });
  }

  archived(): ExerciseReferenceBuilder {
    return new ExerciseReferenceBuilder({ ...this.fields, isArchived: true });
  }

  build(): ExerciseReference {
    return Object.freeze({ ...this.fields });
  }
}

export const anExerciseReference = (): ExerciseReferenceBuilder =>
  new ExerciseReferenceBuilder({
    id: exerciseIdOf('exercise-pushup'),
    name: 'Pushups',
    isCustom: false,
    isArchived: false,
    trackedMetrics: Object.freeze(['reps'] as const),
  });

export class RoutineExerciseBuilder {
  constructor(private readonly value: RoutineExercise) {}

  from(reference: ExerciseReferenceBuilder): RoutineExerciseBuilder {
    return new RoutineExerciseBuilder(Object.freeze({ status: 'available', ...reference.build() }));
  }

  unknown(id: string): RoutineExerciseBuilder {
    return new RoutineExerciseBuilder(Object.freeze({ status: 'unknown', id: exerciseIdOf(id) }));
  }

  build(): RoutineExercise {
    return this.value;
  }
}

export const aRoutineExercise = (): RoutineExerciseBuilder =>
  new RoutineExerciseBuilder(
    Object.freeze({ status: 'available', ...anExerciseReference().build() }),
  );

interface EstimateSeconds {
  readonly exact: number;
  readonly estimated: number;
  readonly repBasedStepCount: number;
}

export class EstimateBuilder {
  constructor(private readonly parts: EstimateSeconds) {}

  seconds(parts: EstimateSeconds): EstimateBuilder {
    return new EstimateBuilder(parts);
  }

  build(): DurationEstimate {
    const exact = seconds(this.parts.exact);
    const estimated = seconds(this.parts.estimated);
    return Object.freeze({
      total: addDurations(exact, estimated),
      exact,
      estimated,
      repBasedStepCount: this.parts.repBasedStepCount,
    });
  }
}

/** The demo routine's estimate: 360 s exact + 108 s for 3 rep-based sets. */
export const anEstimate = (): EstimateBuilder =>
  new EstimateBuilder({ exact: 360, estimated: 108, repBasedStepCount: 3 });

/** Real issues of a routine whose only top-level node is an empty block (`routines.emptyBlock`). */
export const draftIssues = (): readonly RoutineIssue[] =>
  unwrapErr(validateRoutine(aRoutine().with(aBlock().withNoChildren()).build())).issues;

const exerciseMap = (
  exercises: readonly RoutineExercise[],
): ReadonlyMap<ExerciseId, RoutineExercise> =>
  new Map(exercises.map((exercise) => [exercise.id, exercise]));

export class RoutineCheckBuilder {
  constructor(
    private readonly status: 'ready' | 'draft',
    private readonly exercises: readonly RoutineExercise[],
  ) {}

  draft(): RoutineCheckBuilder {
    return new RoutineCheckBuilder('draft', this.exercises);
  }

  withExercises(...exercises: readonly RoutineExercise[]): RoutineCheckBuilder {
    return new RoutineCheckBuilder(this.status, exercises);
  }

  build(): RoutineCheck {
    const exercises = exerciseMap(this.exercises);
    return this.status === 'ready'
      ? Object.freeze({ status: 'ready', estimate: anEstimate().build(), exercises })
      : Object.freeze({ status: 'draft', issues: draftIssues(), exercises });
  }
}

export const aRoutineCheck = (): RoutineCheckBuilder => new RoutineCheckBuilder('ready', []);

interface StepPosition {
  readonly number: number;
  readonly rounds?: readonly RoundPosition[];
}

interface WorkStepOptions extends StepPosition {
  readonly exercise?: ExerciseReferenceBuilder;
}

const workOrigin = ({ number, rounds = [], exercise = anExerciseReference() }: WorkStepOptions) => {
  const reference = exercise.build();
  return {
    number,
    rounds: Object.freeze([...rounds]),
    path: Object.freeze([0]),
    exerciseStepId: exerciseStepIdOf(`step-${reference.id}`),
    exerciseId: reference.id,
    set: Object.freeze({ number: 1, of: 1 }),
    exercise: Object.freeze({ status: 'available' as const, ...reference }),
  };
};

/** A numbered timed work step ("Pushups 40 s"). */
export const aTimedPreviewStep = (
  options: WorkStepOptions & { readonly seconds: number },
): PreviewStep => {
  const duration: Duration = seconds(options.seconds);
  return Object.freeze({
    kind: 'work-timed',
    ...workOrigin(options),
    duration,
    target: Object.freeze({ duration }),
  });
};

/** A numbered reps work step ("Squats 12 reps", or "until done" with `reps: null`). */
export const aRepsPreviewStep = (
  options: WorkStepOptions & { readonly reps: number | null },
): PreviewStep =>
  Object.freeze({
    kind: 'work-reps',
    ...workOrigin(options),
    reps: options.reps,
    target: Object.freeze(options.reps === null ? {} : { reps: options.reps }),
  });

/** A numbered rest ("Rest 90 s · between rounds"); a standalone rest refers to its node. */
export const aRestPreviewStep = (
  options: StepPosition & { readonly seconds: number; readonly restOrigin: RestOrigin },
): PreviewStep =>
  Object.freeze({
    kind: 'rest',
    number: options.number,
    rounds: Object.freeze([...(options.rounds ?? [])]),
    path: Object.freeze([0]),
    restOrigin: options.restOrigin,
    duration: seconds(options.seconds),
    restStepId: options.restOrigin === 'standalone' ? restStepIdOf(`rest-${options.number}`) : null,
  });

export class RoutinePreviewBuilder {
  constructor(
    private readonly status: 'ready' | 'draft',
    private readonly steps: readonly PreviewStep[],
  ) {}

  withSteps(...steps: readonly PreviewStep[]): RoutinePreviewBuilder {
    return new RoutinePreviewBuilder(this.status, steps);
  }

  draft(): RoutinePreviewBuilder {
    return new RoutinePreviewBuilder('draft', this.steps);
  }

  build(): RoutinePreview {
    return this.status === 'ready'
      ? Object.freeze({
          status: 'ready',
          estimate: anEstimate().build(),
          steps: Object.freeze([...this.steps]),
        })
      : Object.freeze({ status: 'draft', issues: draftIssues() });
  }
}

export const aRoutinePreview = (): RoutinePreviewBuilder => new RoutinePreviewBuilder('ready', []);

export class RoutineListItemBuilder {
  constructor(private readonly fields: RoutineListItem) {}

  withId(id: string): RoutineListItemBuilder {
    return new RoutineListItemBuilder({ ...this.fields, id: routineIdOf(id) });
  }

  named(name: string): RoutineListItemBuilder {
    return new RoutineListItemBuilder({ ...this.fields, name });
  }

  withExerciseCount(exerciseCount: number): RoutineListItemBuilder {
    return new RoutineListItemBuilder({ ...this.fields, exerciseCount });
  }

  updatedAt(epochMilliseconds: number): RoutineListItemBuilder {
    return new RoutineListItemBuilder({
      ...this.fields,
      updatedAt: unwrap(instantFromEpochMilliseconds(epochMilliseconds)),
    });
  }

  draft(problemCount: number): RoutineListItemBuilder {
    return new RoutineListItemBuilder({
      ...this.fields,
      readiness: Object.freeze({ status: 'draft', problemCount }),
    });
  }

  build(): RoutineListItem {
    return Object.freeze({ ...this.fields });
  }
}

export const aRoutineListItem = (): RoutineListItemBuilder =>
  new RoutineListItemBuilder({
    id: routineIdOf(nextId('routine')),
    name: 'Demo circuit',
    readiness: Object.freeze({ status: 'ready', estimate: anEstimate().build() }),
    exerciseCount: 2,
    updatedAt: unwrap(instantFromEpochMilliseconds(DEFAULT_UPDATED_AT)),
  });
