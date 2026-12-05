import { createToken } from '@shared/application/di/token';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { SessionEvent } from './session-events';
import type { CueOutputError } from './workout-errors';

/**
 * **Observer** (S3-11, S3-12, ADR-002 §4, ADR-006 §T4): the session publishes every transition's
 * events on its bus; each cue is a separate subscriber behind its own port (`AudioCueSubscriber`,
 * `VoiceCueSubscriber`, `HapticCueSubscriber`, `KeepAwakeSubscriber`). A new cue is a new
 * subscriber; the engine, the session and the bus do not change. The bus lives in
 * `workout/application` (one module uses it); module-to-module events (`WorkoutCompleted` → stats,
 * Sprint 5) get their own mediator then.
 *
 * Phase 2 (core-dev, test-first), one file each in `workout/application`:
 * - `createWorkoutEventBus(subscribers): WorkoutEventBus` — delivers each event to every
 *   subscriber in order, subscribers in registration order;
 * - **Decorators** around subscribers: `withErrorIsolation(subscriber, logger)` (a throw or an
 *   `err` is logged once through `Logger`, the others still receive the event, the timer is
 *   unaffected) and `withStaleEventFilter(subscriber, STALE_CUE_THRESHOLD)` (drops events whose
 *   `at` is older than the threshold at `context.now`; applied to every cue subscriber);
 * - the four cue subscribers and the cue text table (`cue-texts.ts`, the only place with wording).
 */

/** When the events are delivered; staleness is `context.now − event.at`. */
export interface DeliveryContext {
  readonly now: Instant;
}

export interface WorkoutEventSubscriber {
  /** For logs, e.g. `VoiceCueSubscriber`. */
  readonly name: string;
  handle(event: SessionEvent, context: DeliveryContext): Promise<Result<void, CueOutputError>>;
}

export interface WorkoutEventBus {
  /** Resolves once every subscriber handled every event; never rejects. */
  publish(events: readonly SessionEvent[], context: DeliveryContext): Promise<void>;
}

/** The decorated cue subscribers, built once by the composition root. */
export const WorkoutCueSubscribersToken =
  createToken<readonly WorkoutEventSubscriber[]>('workout.CueSubscribers');
