import { domainError } from '@shared/domain/domain-error';
import { toSeconds } from '@shared/domain/duration';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { anExerciseStep, aRoutine } from '@test/builders/routine.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { unwrap } from '@test/support/unwrap';

import { flattenRoutine } from '../domain/flatten-routine';
import { validateRoutine } from '../domain/validate-routine';

import { inspectRoutine, numberedPreviewSteps, resolveExercises } from './routine-inspection';

const PUSHUPS = anExerciseReference().withId(DEMO_EXERCISES.pushups).named('Pushups').build();
const SQUAT = anExerciseReference()
  .withId(DEMO_EXERCISES.squats)
  .named('Bodyweight Squat')
  .archived()
  .build();

describe('resolveExercises', () => {
  it('looks every distinct exercise of all routines up in one call', async () => {
    const lookup = new FakeExerciseReferences([PUSHUPS, SQUAT]);
    const other = aRoutine()
      .with(
        anExerciseStep().forExercise(DEMO_EXERCISES.pushups),
        anExerciseStep().forExercise('ghost'),
      )
      .build();

    await resolveExercises(lookup.getExerciseReferences, [aDemoRoutine(), other]);

    expect(lookup.calls).toEqual([[PUSHUPS.id, SQUAT.id, exerciseIdOf('ghost')]]);
  });

  it('marks found exercises available (archived included) and missing ones unknown', async () => {
    const lookup = new FakeExerciseReferences([SQUAT]);
    const routine = aRoutine()
      .with(
        anExerciseStep().forExercise(DEMO_EXERCISES.squats),
        anExerciseStep().forExercise('ghost'),
      )
      .build();

    const exercises = unwrap(await resolveExercises(lookup.getExerciseReferences, [routine]));

    expect(exercises).toEqual(
      new Map([
        [SQUAT.id, { status: 'available', ...SQUAT }],
        [exerciseIdOf('ghost'), { status: 'unknown', id: 'ghost' }],
      ]),
    );
  });

  it('passes a lookup failure through', async () => {
    const error = domainError('exercises.storageFailed', 'The exercise library could not be read.');
    const lookup = new FakeExerciseReferences().failWith(error);

    expect(await resolveExercises(lookup.getExerciseReferences, [aDemoRoutine()])).toEqual({
      ok: false,
      error,
    });
  });
});

describe('inspectRoutine', () => {
  it('flattens and estimates a ready routine', async () => {
    const exercises = unwrap(
      await resolveExercises(new FakeExerciseReferences([PUSHUPS, SQUAT]).getExerciseReferences, [
        aDemoRoutine(),
      ]),
    );

    const inspection = inspectRoutine(aDemoRoutine(), exercises);

    expect(inspection.status).toBe('ready');
    expect(inspection.status === 'ready' && inspection.steps).toHaveLength(11);
    expect(inspection.status === 'ready' && toSeconds(inspection.estimate.total)).toBe(468);
  });

  it('reports the issues of a draft, unknown exercises included', async () => {
    const exercises = unwrap(
      await resolveExercises(new FakeExerciseReferences([PUSHUPS]).getExerciseReferences, [
        aDemoRoutine(),
      ]),
    );

    expect(inspectRoutine(aDemoRoutine(), exercises)).toEqual({
      status: 'draft',
      issues: [expect.objectContaining({ code: 'routines.unknownExercise', path: [0, 2] })],
    });
  });
});

describe('numberedPreviewSteps', () => {
  const steps = flattenRoutine(unwrap(validateRoutine(aDemoRoutine())));

  it('numbers the steps from 1 and attaches each work step its exercise', async () => {
    const exercises = unwrap(
      await resolveExercises(new FakeExerciseReferences([PUSHUPS, SQUAT]).getExerciseReferences, [
        aDemoRoutine(),
      ]),
    );

    const preview = numberedPreviewSteps(steps, exercises);

    expect(preview.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(preview[0]).toMatchObject({
      kind: 'work-timed',
      exercise: { status: 'available', name: 'Pushups' },
    });
    expect(preview[1]).not.toHaveProperty('exercise');
  });

  it('treats a work step without a resolved exercise as a programmer error', () => {
    expect(() => numberedPreviewSteps(steps, new Map())).toThrow(/pushups/);
  });
});
