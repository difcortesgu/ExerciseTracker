import type { GetLockScreenCues } from '@modules/settings';
import type { Logger } from '@shared/application/logger';
import type {
  NotificationError,
  NotificationScheduler,
} from '@shared/application/notification-scheduler';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { EngineState } from '../../domain/engine-state';
import type { StepKindRegistry } from '../../domain/step-kind';
import { NOTIFICATION_WINDOW } from '../../domain/workout-constants';
import { planNotifications } from '../background/plan-notifications';

import type { BackgroundCuesStatus } from './background-cues';

export interface SessionLockScreenCuesDependencies {
  readonly scheduler: NotificationScheduler;
  readonly getLockScreenCues: GetLockScreenCues;
  readonly registry: StepKindRegistry;
  readonly logger: Logger;
  readonly initial: BackgroundCuesStatus;
  /** Called after `status()` changed (the session refreshes its snapshot). */
  readonly onChange: () => void;
}

/** The session's lock-screen notifications (S4-13, ADR-007 §6). Never throws or rejects. */
export interface SessionLockScreenCues {
  status(): BackgroundCuesStatus;
  /** Background: plans the upcoming phase changes (when on and running). */
  background(state: EngineState, now: Instant): void;
  /**
   * Return: cancels every notification first, re-reads the setting; answers whether the plan
   * window ran out before `now` (Q8).
   */
  foreground(now: Instant): boolean;
  /** Pause, end, finish, dispose: cancels what may still be pending. */
  cancel(): void;
}

/**
 * Lock-screen cues of one session (S4-13, ADR-007 §5-6): on background `cancelAll` then
 * `schedule(planNotifications(now))` while the setting is effectively on; on return `cancelAll`
 * first (phases that passed are not replayed as cues), the setting re-read through `@modules/settings`
 * `GetLockScreenCues` (an `err` reads as off). Failures are logged; the workout continues. Never
 * prompts for the permission.
 */
export function createSessionLockScreenCues(
  deps: SessionLockScreenCuesDependencies,
): SessionLockScreenCues {
  let status = deps.initial;
  let pending = false;
  // Scheduler calls run one after another, so a cancel never overtakes an earlier schedule.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (operation: () => Promise<void>): Promise<void> => {
    queue = queue.then(operation);
    return queue;
  };
  /** The last planned instant when the plan filled the window, else `null` (nothing ran out). */
  let windowEnd: Instant | null = null;

  const logged = (message: string) => (result: Result<void, NotificationError>) => {
    if (!result.ok) deps.logger.warn(message, { code: result.error.code });
  };
  const cancelAll = (): Promise<void> => {
    pending = false;
    return enqueue(() =>
      deps.scheduler.cancelAll().then(logged('The lock-screen cues could not be cancelled.')),
    );
  };

  return Object.freeze({
    status: () => status,
    background(state: EngineState, now: Instant) {
      const plan = status === 'on' ? planNotifications(state, deps.registry, now) : [];
      if (plan.length === 0) return;
      // The plan is in time order: its last instant is where the window ends.
      const lastAt = plan.reduce((_latest, notification) => notification.at, now);
      windowEnd = plan.length >= NOTIFICATION_WINDOW ? lastAt : null;
      void cancelAll();
      pending = true;
      void enqueue(() =>
        deps.scheduler.schedule(plan).then(logged('The lock-screen cues could not be scheduled.')),
      );
    },
    foreground(now: Instant) {
      const ranOut = windowEnd !== null && now > windowEnd;
      windowEnd = null;
      void cancelAll()
        .then(() => deps.getLockScreenCues())
        .then((read) => {
          const next = read.ok && read.value.on ? 'on' : 'off';
          if (next === status) return;
          status = next;
          deps.onChange();
        });
      return ranOut;
    },
    cancel() {
      if (pending) void cancelAll();
    },
  });
}
