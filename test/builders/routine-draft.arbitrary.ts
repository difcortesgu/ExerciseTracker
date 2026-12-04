import * as fc from 'fast-check';

import type { Routine } from '@modules/routines/domain/routine';

import {
  aBlock,
  anExerciseStep,
  aRestStep,
  aRoutine,
  aSet,
  type NodeBuilder,
  type SetBuilder,
} from './routine.builder';

/**
 * fast-check arbitraries producing **any** routine tree, drafts included (S2-10): 0 or fractional
 * rounds, empty blocks, steps without sets, 0 s rests, fractional reps, full-precision weights and
 * distances, any text. Every node still gets a unique id from the builders. Only values the domain
 * types can hold are produced (durations, weights and distances are non-negative and finite).
 */

const LIMITS = Object.freeze({ maxDepth: 3, maxChildren: 4, maxSets: 3 });

const anyAmount = fc.double({ min: 0, max: 10_000, noNaN: true, noDefaultInfinity: true });
/** Rounds or reps as a draft may hold them; `-0` is read back as `0` (JSON has no negative zero). */
const anyWholeOrNot = fc
  .oneof(
    fc.integer({ min: -2, max: 60 }),
    fc.double({ min: -2, max: 60, noNaN: true, noDefaultInfinity: true }),
  )
  .map((value) => value + 0);
const optional = <T>(arbitrary: fc.Arbitrary<T>) => fc.option(arbitrary, { nil: undefined });

const anySet: fc.Arbitrary<SetBuilder> = fc
  .record({
    reps: optional(anyWholeOrNot),
    kilograms: optional(anyAmount),
    workSeconds: optional(anyAmount),
    metres: optional(anyAmount),
    restSeconds: anyAmount,
  })
  .map(({ reps, kilograms, workSeconds, metres, restSeconds }) => {
    const base = aSet().withoutReps().restAfter(restSeconds);
    const withReps = reps === undefined ? base : base.reps(reps);
    const withWeight = kilograms === undefined ? withReps : withReps.weight(kilograms, 'kg');
    const withWork = workSeconds === undefined ? withWeight : withWeight.duration(workSeconds);
    return metres === undefined ? withWork : withWork.distance(metres, 'm');
  });

const anyExerciseStep: fc.Arbitrary<NodeBuilder> = fc
  .record({
    timed: fc.boolean(),
    exercise: fc.constantFrom('exercise-squat', 'exercise-pushup', 'unknown-exercise'),
    sets: fc.array(anySet, { maxLength: LIMITS.maxSets }),
  })
  .map(({ timed, exercise, sets }) => {
    const step = anExerciseStep()
      .forExercise(exercise)
      .withSets(...sets);
    return timed ? step.timed() : step;
  });

const anyRestStep: fc.Arbitrary<NodeBuilder> = anyAmount.map((seconds) =>
  aRestStep().duration(seconds),
);

const { block: anyBlock } = fc.letrec<{ node: NodeBuilder; block: NodeBuilder }>((tie) => ({
  node: fc.oneof(
    { depthSize: 'small', maxDepth: LIMITS.maxDepth },
    anyExerciseStep,
    anyRestStep,
    tie('block'),
  ),
  block: fc
    .record({
      label: fc.string({ maxLength: 50 }),
      repeat: anyWholeOrNot,
      rest: anyAmount,
      children: fc.array(tie('node'), { maxLength: LIMITS.maxChildren }),
    })
    .map(({ label, repeat, rest, children }) =>
      aBlock()
        .label(label)
        .repeat(repeat)
        .restBetweenRounds(rest)
        .with(...children),
    ),
}));

/** Any routine, ready or draft, with any name and notes. */
export const anyRoutine = (): fc.Arbitrary<Routine> =>
  fc
    .record({
      name: fc.string({ maxLength: 100 }),
      notes: fc.string({ maxLength: 200 }),
      children: fc.array(fc.oneof(anyExerciseStep, anyRestStep, anyBlock), {
        maxLength: LIMITS.maxChildren,
      }),
    })
    .map(({ name, notes, children }) =>
      aRoutine()
        .named(name)
        .withNotes(notes)
        .with(...children)
        .build(),
    );
