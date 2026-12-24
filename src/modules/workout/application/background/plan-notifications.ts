import type { LocalNotification } from '@shared/application/notification-scheduler';
import type { Instant } from '@shared/domain/instant';

import type { EngineState } from '../../domain/engine-state';
import { nextPlayedStep } from '../../domain/position';
import type { StepKindRegistry } from '../../domain/step-kind';
import { upcomingPhaseChanges, type PhaseChange } from '../../domain/upcoming-phase-changes';
import { NOTIFICATION_WINDOW } from '../../domain/workout-constants';

import { NOTIFICATION_TEXTS, notificationOf } from './notification-texts';

/**
 * The lock-screen notification plan at `now` (S4-11, Q8, ADR-007 §5): one notification per
 * upcoming phase change (`upcomingPhaseChanges`), at most `NOTIFICATION_WINDOW`, worded by
 * `notification-texts.ts`. Empty while not running.
 */
export function planNotifications(
  state: EngineState,
  registry: StepKindRegistry,
  now: Instant,
): readonly LocalNotification[] {
  const notificationAt = (change: PhaseChange): LocalNotification =>
    Object.freeze({
      at: change.at,
      ...(change.kind === 'finished'
        ? NOTIFICATION_TEXTS.workoutComplete
        : notificationOf(change.step, nextPlayedStep(state.timeline, change.stepIndex, registry))),
    });
  return Object.freeze(upcomingPhaseChanges(state, now, NOTIFICATION_WINDOW).map(notificationAt));
}
