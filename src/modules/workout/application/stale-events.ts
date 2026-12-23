import { toMilliseconds, type Duration } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';

import type { DeliveryContext } from './workout-event-bus';

/**
 * The one staleness rule (S3-09, S3-15, ADR-006 §T6): an event is stale when it happened more
 * than `threshold` before it is delivered (catch-up after the background or a stalled JS thread).
 * Used by the cue filter Decorator and by the session (no log sheet for a stale set).
 */
export function isStaleEvent(
  event: { readonly at: Instant },
  context: DeliveryContext,
  threshold: Duration,
): boolean {
  return context.now - event.at > toMilliseconds(threshold);
}
