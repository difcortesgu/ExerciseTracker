import { aTimedJournalHeader } from '@test/contracts/workout/journal-store.contract';
import { aQuickWorkoutFixture } from '@test/support/quick-workout-fixture';
import { unwrap } from '@test/support/unwrap';

import { createWorkoutSlot } from '../workout-slot';

import { createStartQuickWorkout } from './start-quick-workout';

function aStartQuickWorkout() {
  const fixture = aQuickWorkoutFixture();
  const startQuickWorkout = createStartQuickWorkout({
    ...fixture.dependencies,
    slot: createWorkoutSlot(),
  });
  return { fixture, startQuickWorkout };
}

describe('StartQuickWorkout (S4-15, Q2)', () => {
  it('starts an empty quick workout in the one-workout slot', async () => {
    const { fixture, startQuickWorkout } = aStartQuickWorkout();

    const session = unwrap(await startQuickWorkout());

    expect(session.snapshot()).toMatchObject({ phase: 'running', exercises: [] });
    expect(await startQuickWorkout()).toMatchObject({
      ok: false,
      error: { code: 'workout.alreadyRunning' },
    });
    session.dispose();
    fixture.journal.clear(); // Discarded on the resume prompt.
    expect((await startQuickWorkout()).ok).toBe(true);
  });

  describe('an unfinished workout (R2)', () => {
    it('refuses while a journal exists, keeping that journal, and frees the slot', async () => {
      const { fixture, startQuickWorkout } = aStartQuickWorkout();
      fixture.journal.begin(aTimedJournalHeader());

      const result = await startQuickWorkout();

      expect(result).toMatchObject({ ok: false, error: { code: 'workout.unfinishedWorkout' } });
      expect(unwrap(fixture.journal.load())).toEqual({
        header: aTimedJournalHeader(),
        entries: [],
      });
      fixture.journal.clear();
      expect((await startQuickWorkout()).ok).toBe(true);
    });

    it('refuses while a corrupt journal exists and passes an unreadable one on', async () => {
      const corrupt = aStartQuickWorkout();
      corrupt.fixture.journal.corrupt('bad');
      const unreadable = aStartQuickWorkout();
      unreadable.fixture.journal.failWith('disk');

      expect(await corrupt.startQuickWorkout()).toMatchObject({
        error: { code: 'workout.unfinishedWorkout' },
      });
      expect(await unreadable.startQuickWorkout()).toMatchObject({
        error: { code: 'workout.journalStorage' },
      });
    });
  });
});
