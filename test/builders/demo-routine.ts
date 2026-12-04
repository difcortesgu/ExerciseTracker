import type { Routine } from '@modules/routines/domain/routine';

import { aBlock, anExerciseStep, aRestStep, aRoutine, aSet } from './routine.builder';

/** Exercise ids of the demo routine (S2-24 uses "Pushups" and "Bodyweight Squat"). */
export const DEMO_EXERCISES = Object.freeze({ pushups: 'pushups', squats: 'bodyweight-squat' });

/**
 * The demo routine of the sprint (demo criterion 2): "Demo circuit" = one block of 3 rounds with
 * 90 s rest between rounds holding Pushups timed 40 s, a 20 s rest and Squats 12 reps (0 s rest
 * after each set). Flattened: 11 steps; estimate 468 s (360 s exact + 108 s for 3 rep-based sets).
 */
export const aDemoRoutine = (): Routine =>
  aRoutine()
    .withId('demo')
    .named('Demo circuit')
    .withRoot(
      aBlock()
        .withId('root')
        .with(
          aBlock()
            .withId('circuit')
            .repeat(3)
            .restBetweenRounds(90)
            .with(
              anExerciseStep()
                .withId('pushups-step')
                .forExercise(DEMO_EXERCISES.pushups)
                .timed()
                .withSets(aSet().withoutReps().duration(40).restAfter(0)),
              aRestStep().withId('rest-20').duration(20),
              anExerciseStep()
                .withId('squats-step')
                .forExercise(DEMO_EXERCISES.squats)
                .withSets(aSet().reps(12).restAfter(0)),
            ),
        ),
    )
    .build();
