import type { WorkoutSession } from '@modules/workout/application/session/workout-session';

import { defineContract } from '../contract-harness';

/**
 * What the contract needs besides the session: `change()` makes the session's state change once
 * (the scripted fake shows its next snapshot; the real session's test dispatches a command or
 * ticks with time advanced).
 */
export interface WorkoutSessionFixture {
  readonly session: WorkoutSession;
  change(): void;
}

/**
 * Contract of the observable store presentation subscribes to with `useSyncExternalStore`
 * (S3-11, ADR-006 §T2): `FakeWorkoutSession` and the real session are interchangeable for it.
 */
export const describeWorkoutSessionContract = defineContract<WorkoutSessionFixture>(
  'WorkoutSession',
  (fixture) => {
    const session = () => fixture().session;

    it('returns the same snapshot object until something changes', () => {
      expect(session().snapshot()).toBe(session().snapshot());
    });

    it('calls each listener after a change, when the new snapshot is readable', () => {
      const before = session().snapshot();
      const seen: unknown[] = [];
      session().subscribe(() => seen.push(session().snapshot()));

      fixture().change();

      expect(seen).toHaveLength(1);
      expect(seen[0]).not.toBe(before);
      expect(seen[0]).toBe(session().snapshot());
    });

    it('stops calling a listener once unsubscribed; unsubscribing twice is harmless', () => {
      const listener = jest.fn();
      const unsubscribe = session().subscribe(listener);

      unsubscribe();
      unsubscribe();
      fixture().change();

      expect(listener).not.toHaveBeenCalled();
    });

    it('ignores a save retry while no save has failed', () => {
      const before = session().snapshot();

      session().retrySave();

      expect(session().snapshot()).toBe(before);
    });

    it('can be disposed more than once', () => {
      session().dispose();

      expect(() => session().dispose()).not.toThrow();
    });
  },
);
