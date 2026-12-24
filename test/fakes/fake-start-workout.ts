import type { QuickWorkoutSession } from '@modules/workout/application/quick/quick-workout-session';
import type { StartQuickWorkout } from '@modules/workout/application/quick/start-quick-workout';
import type { WorkoutSession } from '@modules/workout/application/session/workout-session';
import type { StartWorkout } from '@modules/workout/application/start-workout';
import { unfinishedWorkout } from '@modules/workout/application/workout-errors';
import type { RoutineId } from '@shared/domain/ids';
import { err, ok } from '@shared/domain/result';

export interface ArrangedSessions {
  readonly timed?: WorkoutSession;
  readonly quick?: QuickWorkoutSession;
}

/**
 * Fake of the `StartWorkout` and `StartQuickWorkout` use cases (R2) for screen tests: answers the
 * arranged sessions, or `workout.unfinishedWorkout` while `withUnfinishedWorkout()` holds (until
 * `discardUnfinishedWorkout()`, e.g. after Discard or Resume on the prompt). `starts` records each
 * call (`'quick'` for a quick workout). A refusal needs no session; a start without an arranged
 * session is a test set-up error.
 */
export class FakeStartWorkout {
  private calls: readonly (RoutineId | 'quick')[] = Object.freeze([]);
  private unfinished = false;

  constructor(private readonly sessions: ArrangedSessions = {}) {}

  get starts(): readonly (RoutineId | 'quick')[] {
    return this.calls;
  }

  withUnfinishedWorkout(): this {
    this.unfinished = true;
    return this;
  }

  discardUnfinishedWorkout(): void {
    this.unfinished = false;
  }

  readonly startWorkout: StartWorkout = (routineId) =>
    this.start(routineId, this.sessions.timed, 'timed');

  readonly startQuickWorkout: StartQuickWorkout = () =>
    this.start('quick', this.sessions.quick, 'quick');

  private start<S>(call: RoutineId | 'quick', session: S | undefined, kind: string) {
    this.calls = Object.freeze([...this.calls, call]);
    if (this.unfinished) return Promise.resolve(err(unfinishedWorkout()));
    if (session === undefined) throw new Error(`FakeStartWorkout has no ${kind} session arranged.`);
    return Promise.resolve(ok(session));
  }
}
