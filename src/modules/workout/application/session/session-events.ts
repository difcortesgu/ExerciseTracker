import type { Instant } from '@shared/domain/instant';

import type { WorkoutEvent } from '../../domain/workout-events';

/**
 * Events published on the session's event bus (ADR-006 §T4): the engine's domain events plus the
 * session's own lifecycle events, so lifecycle-driven cues stay Observer subscribers too
 * (keep-awake re-activates on `SessionForegrounded` and releases on `SessionDisposed`; voice stops
 * on `SessionBackgrounded`). Lifecycle events are produced at `now`, so they are never stale.
 */
export type SessionLifecycleEvent =
  | { readonly type: 'SessionBackgrounded'; readonly at: Instant }
  | { readonly type: 'SessionForegrounded'; readonly at: Instant }
  | { readonly type: 'SessionDisposed'; readonly at: Instant };

export type SessionEvent = WorkoutEvent | SessionLifecycleEvent;
