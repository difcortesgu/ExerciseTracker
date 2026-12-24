import type { SessionEvent } from '@modules/workout/application/session/session-events';
import type { FinishReason } from '@modules/workout/domain/engine-state';
import type { TimelineStep } from '@modules/workout/domain/timeline';

import { at } from '../support/workout-engine';

/**
 * Builders of session bus events (S3-11, S3-12); `seconds` is the instant after T0
 * (`test/support/workout-engine`), so `{ now: at(seconds) }` delivers them fresh.
 */

export const aWorkoutStarted = (seconds = 0): SessionEvent => ({
  type: 'WorkoutStarted',
  at: at(seconds),
});

export const aStepStarted = (
  step: TimelineStep,
  next: TimelineStep | null = null,
  options: { readonly stepIndex?: number; readonly seconds?: number } = {},
): SessionEvent => ({
  type: 'StepStarted',
  at: at(options.seconds ?? 0),
  stepIndex: options.stepIndex ?? 1,
  step,
  next,
});

export const aCountdownTick = (secondsLeft = 3, seconds = 0): SessionEvent => ({
  type: 'CountdownTick',
  at: at(seconds),
  stepIndex: 1,
  secondsLeft,
});

export const aWorkoutPaused = (seconds = 0): SessionEvent => ({
  type: 'WorkoutPaused',
  at: at(seconds),
  stepIndex: 1,
});

export const aWorkoutResumed = (seconds = 0): SessionEvent => ({
  type: 'WorkoutResumed',
  at: at(seconds),
  stepIndex: 1,
});

export const aWorkoutFinished = (
  reason: FinishReason = 'completed',
  seconds = 0,
): SessionEvent => ({
  type: 'WorkoutFinished',
  at: at(seconds),
  reason,
});

export const aLifecycleEvent = (
  type: 'SessionBackgrounded' | 'SessionForegrounded' | 'SessionDisposed',
  seconds = 0,
): SessionEvent => ({ type, at: at(seconds) });
