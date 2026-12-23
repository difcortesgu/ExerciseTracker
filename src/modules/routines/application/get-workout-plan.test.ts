import { domainError } from '@shared/domain/domain-error';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { routineIdOf } from '@test/builders/routine-ids';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { aWorkoutPlan, DEMO_EXERCISE_REFERENCES } from '@test/builders/workout-plan.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { createGetWorkoutPlan } from './get-workout-plan';

const { pushups, squats } = DEMO_EXERCISE_REFERENCES;
const demo = aDemoRoutine();

function setUp(lookup = new FakeExerciseReferences([pushups, squats])) {
  const store = new InMemoryRoutineStore([
    { routine: demo, updatedAt: unwrap(instantFromEpochMilliseconds(1)) },
  ]);
  const logger = new RecordingLogger();
  const getWorkoutPlan = createGetWorkoutPlan({
    reader: store,
    getExerciseReferences: lookup.getExerciseReferences,
    logger,
  });
  return { store, lookup, logger, getWorkoutPlan };
}

describe('createGetWorkoutPlan (S3-03)', () => {
  it('returns the routine, the step list the preview shows and its exercises', async () => {
    const { getWorkoutPlan } = setUp();

    const plan = unwrap(await getWorkoutPlan(demo.id));

    expect(plan.routine).toBe(demo);
    expect(plan.steps).toEqual(aWorkoutPlan().build().steps);
    expect([...plan.exercises.entries()]).toEqual([
      [pushups.id, pushups],
      [squats.id, squats],
    ]);
  });

  it('looks every exercise up once, in a single call', async () => {
    const { getWorkoutPlan, lookup } = setUp();

    await getWorkoutPlan(demo.id);

    expect(lookup.calls).toEqual([[pushups.id, squats.id]]);
  });

  it('keeps a routine with an archived exercise playable, with the exercise name (D2)', async () => {
    const archived = anExerciseReference()
      .withId(squats.id)
      .named('Bodyweight Squat')
      .archived()
      .build();
    const { getWorkoutPlan } = setUp(new FakeExerciseReferences([pushups, archived]));

    const plan = unwrap(await getWorkoutPlan(demo.id));

    expect(plan.exercises.get(squats.id)).toEqual(archived);
  });

  it('refuses a Draft with routines.notReady and its issues, and logs it', async () => {
    const { getWorkoutPlan, logger } = setUp(new FakeExerciseReferences([pushups]));

    const error = unwrapErr(await getWorkoutPlan(demo.id));

    expect(error.code).toBe('routines.notReady');
    expect(error).toMatchObject({
      issues: [expect.objectContaining({ code: 'routines.unknownExercise' })],
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('answers routines.notFound for an unknown id, logged at info, without a lookup', async () => {
    const { getWorkoutPlan, logger, lookup } = setUp();

    expect(unwrapErr(await getWorkoutPlan(routineIdOf('missing'))).code).toBe('routines.notFound');
    expect(logger.entriesAt('info')).toHaveLength(1);
    expect(lookup.calls).toEqual([]);
  });

  it('returns and logs a storage failure', async () => {
    const { getWorkoutPlan, store, logger } = setUp();
    store.failWith(new Error('disk I/O error'));

    expect(unwrapErr(await getWorkoutPlan(demo.id)).code).toBe('routines.storageFailed');
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('returns and logs an exercise lookup failure', async () => {
    const error = domainError(
      'exercises.seedFailed',
      'The exercise library could not be prepared.',
    );
    const { getWorkoutPlan, logger } = setUp(new FakeExerciseReferences().failWith(error));

    expect(await getWorkoutPlan(demo.id)).toEqual({ ok: false, error });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
