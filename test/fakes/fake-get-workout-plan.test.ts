import { domainError } from '@shared/domain/domain-error';
import { routineIdOf } from '@test/builders/routine-ids';
import { aWorkoutPlan } from '@test/builders/workout-plan.builder';

import { FakeGetWorkoutPlan } from './fake-get-workout-plan';

const plan = aWorkoutPlan().build();

describe('FakeGetWorkoutPlan', () => {
  it('answers the arranged plan of a routine and records the ids asked for', async () => {
    const fake = new FakeGetWorkoutPlan([plan]);

    expect(await fake.getWorkoutPlan(plan.routine.id)).toEqual({ ok: true, value: plan });
    expect(fake.calls).toEqual([plan.routine.id]);
  });

  it('answers routines.notFound for a routine without a plan', async () => {
    const fake = new FakeGetWorkoutPlan();

    expect(await fake.getWorkoutPlan(routineIdOf('missing'))).toEqual({
      ok: false,
      error: expect.objectContaining({ code: 'routines.notFound', details: { id: 'missing' } }),
    });
  });

  it('answers the arranged error for every routine', async () => {
    const error = domainError('routines.storageFailed', 'The routines could not be read.');
    const fake = new FakeGetWorkoutPlan([plan]).failWith(error);

    expect(await fake.getWorkoutPlan(plan.routine.id)).toEqual({ ok: false, error });
  });
});
