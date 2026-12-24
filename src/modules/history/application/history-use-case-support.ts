import { createOutcomeLogger } from '@shared/application/outcome-logging';
import type { SessionId } from '@shared/domain/ids';

import type { SessionChanged, SessionChanges } from './session-changes';

/**
 * Logs a failed history result and returns it unchanged: a stale link (`history.notFound`) at
 * `info`, the user's own invalid input not at all, everything else at `warn`.
 */
export const logged = createOutcomeLogger({
  infoCodes: ['history.notFound'],
  unloggedCodes: ['workout.invalidSetLog', 'history.setLogNotEditable'],
});

/** Publishes `change` of `sessionId` on the **Observer** subject after a successful write. */
export function announce(
  changes: SessionChanges,
  sessionId: SessionId,
  change: SessionChanged['change'],
): void {
  changes.publish(Object.freeze({ type: 'SessionChanged', sessionId, change }));
}
