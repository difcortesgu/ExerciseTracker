import { domainError } from '@shared/domain/domain-error';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap } from '@test/support/unwrap';

import { createRoutineNodeFactory, DEFAULT_WORK_DURATION } from '../domain/routine-node-factory';

import { createCreateExerciseStep } from './create-exercise-step';

const PLANK = anExerciseReference().withId('plank').tracking('time').build();
const SQUAT = anExerciseReference().withId('squat').tracking('weight', 'reps').archived().build();

function setUp(lookup = new FakeExerciseReferences([PLANK, SQUAT])) {
  const logger = new RecordingLogger();
  const createExerciseStep = createCreateExerciseStep({
    getExerciseReferences: lookup.getExerciseReferences,
    nodeFactory: createRoutineNodeFactory(sequentialNodeIds('n')),
    logger,
  });
  return { lookup, logger, createExerciseStep };
}

describe('createCreateExerciseStep (S2-04, S2-21)', () => {
  it('builds a timed step for an exercise that tracks time but not reps', async () => {
    const step = unwrap(await setUp().createExerciseStep(PLANK.id));

    expect(step).toMatchObject({ id: 'n-1', exerciseId: 'plank', mode: 'timed' });
    expect(step.sets[0]?.target.duration).toBe(DEFAULT_WORK_DURATION);
  });

  it('builds a reps step otherwise, archived exercises included', async () => {
    expect(unwrap(await setUp().createExerciseStep(SQUAT.id))).toMatchObject({
      mode: 'reps',
      sets: [{ target: {} }],
    });
  });

  it('looks the exercise up once', async () => {
    const { createExerciseStep, lookup } = setUp();

    await createExerciseStep(PLANK.id);

    expect(lookup.calls).toEqual([[PLANK.id]]);
  });

  it('answers routines.unknownExercise for an id that does not exist', async () => {
    const { createExerciseStep, logger } = setUp();

    expect(await createExerciseStep(exerciseIdOf('ghost'))).toEqual({
      ok: false,
      error: expect.objectContaining({
        code: 'routines.unknownExercise',
        details: { exerciseId: 'ghost' },
      }),
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('returns an exercises failure', async () => {
    const error = domainError('exercises.storageFailed', 'The exercise library could not be read.');

    expect(
      await setUp(new FakeExerciseReferences().failWith(error)).createExerciseStep(PLANK.id),
    ).toEqual({ ok: false, error });
  });
});
