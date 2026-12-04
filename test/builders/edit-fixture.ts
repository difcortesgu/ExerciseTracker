import type { Routine } from '@modules/routines/domain/routine';

import { aBlock, anExerciseStep, aRestStep, aRoutine, aSet } from './routine.builder';

/**
 * A small routine with every node kind and two levels of nesting, with readable ids, for the tree
 * edit tests (S2-05) and the editor view-model tests:
 *
 * ```
 * root
 * ├─ pushups   (timed, 1 set of 40 s)
 * ├─ rest      (20 s)
 * ├─ circuit   (3 rounds, 90 s between rounds)
 * │  ├─ squats (reps, sets of 12 and 10 reps, 60 s rest after each)
 * │  └─ inner  (1 round)
 * │     └─ lunges
 * └─ cooldown  (60 s)
 * ```
 */
export const anEditFixture = (): Routine =>
  aRoutine()
    .withId('fixture')
    .named('Fixture')
    .withRoot(
      aBlock()
        .withId('root')
        .with(
          anExerciseStep()
            .withId('pushups')
            .forExercise('pushup')
            .timed()
            .withSets(aSet().withoutReps().duration(40).restAfter(0)),
          aRestStep().withId('rest').duration(20),
          aBlock()
            .withId('circuit')
            .label('Circuit')
            .repeat(3)
            .restBetweenRounds(90)
            .with(
              anExerciseStep()
                .withId('squats')
                .forExercise('squat')
                .withSets(aSet().reps(12), aSet().reps(10)),
              aBlock()
                .withId('inner')
                .label('Inner')
                .with(anExerciseStep().withId('lunges').forExercise('lunge')),
            ),
          aRestStep().withId('cooldown').duration(60),
        ),
    )
    .build();
