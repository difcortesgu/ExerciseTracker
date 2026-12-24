import { aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';
import { routineIdOf } from '@test/builders/routine-ids';
import { aQuickWorkoutFixture } from '@test/support/quick-workout-fixture';

import { FakeStartWorkout } from './fake-start-workout';
import { FakeWorkoutSession } from './fake-workout-session';

const routineId = routineIdOf('demo');

describe('FakeStartWorkout', () => {
  it('starts the arranged sessions and records each start', async () => {
    const timed = new FakeWorkoutSession(aWorkoutSnapshot().build());
    const quick = aQuickWorkoutFixture().start();
    const fake = new FakeStartWorkout({ timed, quick });

    expect(await fake.startWorkout(routineId)).toEqual({ ok: true, value: timed });
    expect(await fake.startQuickWorkout()).toEqual({ ok: true, value: quick });
    expect(fake.starts).toEqual([routineId, 'quick']);
  });

  it('refuses every start with workout.unfinishedWorkout until the unfinished one is discarded', async () => {
    const timed = new FakeWorkoutSession(aWorkoutSnapshot().build());
    const fake = new FakeStartWorkout({ timed }).withUnfinishedWorkout();
    const refused = {
      ok: false,
      error: expect.objectContaining({ code: 'workout.unfinishedWorkout' }),
    };

    expect(await fake.startWorkout(routineId)).toEqual(refused);
    expect(await fake.startQuickWorkout()).toEqual(refused);
    fake.discardUnfinishedWorkout();
    expect(await fake.startWorkout(routineId)).toEqual({ ok: true, value: timed });
    expect(fake.starts).toEqual([routineId, 'quick', routineId]);
  });

  it('treats a start without an arranged session as a test set-up error', () => {
    const fake = new FakeStartWorkout();

    expect(() => fake.startWorkout(routineId)).toThrow(/no timed session/);
    expect(() => fake.startQuickWorkout()).toThrow(/no quick session/);
  });
});
