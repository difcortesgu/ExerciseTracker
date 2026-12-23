import type { ExerciseReference } from '@modules/exercises/application/exercise-dtos';
import type { WorkoutPlan } from '@modules/routines/application/routine-dtos';
import { flattenRoutine } from '@modules/routines/domain/flatten-routine';
import type { Routine } from '@modules/routines/domain/routine';
import { exerciseIdsOf } from '@modules/routines/domain/routine-iterator';
import { validateRoutine } from '@modules/routines/domain/validate-routine';

import { unwrap } from '../support/unwrap';

import { aDemoRoutine, DEMO_EXERCISES } from './demo-routine';
import { anExerciseReference } from './routine-dtos.builder';

/**
 * Builder of the routines `WorkoutPlan` (S3-03) the workout module plays. The step list comes
 * from the real `validateRoutine` + `flattenRoutine`, as `GetWorkoutPlan` produces it. Default:
 * the demo routine with "Pushups" (timed, tracks reps) and "Bodyweight Squat" (12 reps).
 */

export const DEMO_EXERCISE_REFERENCES = Object.freeze({
  pushups: anExerciseReference().withId(DEMO_EXERCISES.pushups).named('Pushups').build(),
  squats: anExerciseReference()
    .withId(DEMO_EXERCISES.squats)
    .named('Bodyweight Squat')
    .tracking('reps', 'weight')
    .build(),
});

export class WorkoutPlanBuilder {
  constructor(
    private readonly routine: Routine,
    private readonly references: readonly ExerciseReference[] | 'generated',
  ) {}

  forRoutine(routine: Routine): WorkoutPlanBuilder {
    return new WorkoutPlanBuilder(routine, this.references);
  }

  withExercises(...references: readonly ExerciseReference[]): WorkoutPlanBuilder {
    return new WorkoutPlanBuilder(this.routine, references);
  }

  /** One reference named after its id (tracking reps) for every exercise of the routine. */
  withGeneratedExercises(): WorkoutPlanBuilder {
    return new WorkoutPlanBuilder(this.routine, 'generated');
  }

  build(): WorkoutPlan {
    const references =
      this.references === 'generated'
        ? [...exerciseIdsOf(this.routine)].map((id) =>
            anExerciseReference().withId(id).named(id).build(),
          )
        : this.references;
    return Object.freeze({
      routine: this.routine,
      steps: flattenRoutine(unwrap(validateRoutine(this.routine))),
      exercises: new Map(references.map((reference) => [reference.id, reference])),
    });
  }
}

export const aWorkoutPlan = (): WorkoutPlanBuilder =>
  new WorkoutPlanBuilder(aDemoRoutine(), Object.values(DEMO_EXERCISE_REFERENCES));
