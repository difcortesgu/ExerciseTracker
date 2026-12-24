import { aQuickWorkoutFixture } from '@test/support/quick-workout-fixture';
import { unwrap } from '@test/support/unwrap';

import { createWorkoutSlot } from '../workout-slot';

import { createStartQuickWorkout } from './start-quick-workout';

describe('StartQuickWorkout (S4-15, Q2)', () => {
  it('starts an empty quick workout in the one-workout slot', async () => {
    const fixture = aQuickWorkoutFixture();
    const slot = createWorkoutSlot();
    const startQuickWorkout = createStartQuickWorkout({ ...fixture.dependencies, slot });

    const session = unwrap(await startQuickWorkout());

    expect(session.snapshot()).toMatchObject({ phase: 'running', exercises: [] });
    expect(await startQuickWorkout()).toMatchObject({
      ok: false,
      error: { code: 'workout.alreadyRunning' },
    });
    session.dispose();
    expect((await startQuickWorkout()).ok).toBe(true);
  });
});
