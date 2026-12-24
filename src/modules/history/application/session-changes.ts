import { createToken } from '@shared/application/di/token';
import type { Logger } from '@shared/application/logger';
import type { Unsubscribe } from '@shared/application/subscription';
import type { SessionId } from '@shared/domain/ids';

/** Domain event (S4-14): a saved session was recorded, edited or deleted. */
export interface SessionChanged {
  readonly type: 'SessionChanged';
  readonly sessionId: SessionId;
  readonly change: 'recorded' | 'setLogUpdated' | 'setLogDeleted' | 'deleted';
}

/**
 * **Observer** subject for `SessionChanged` (ADR-007 §2): the history use cases publish after a
 * successful write; the History list refreshes on it now, Sprint 5 stats subscribes later. One
 * instance per container (`createSessionChanges()`, core-dev, in this file). A throwing listener
 * is logged and does not stop the others.
 */
export interface SessionChanges {
  publish(event: SessionChanged): void;
  subscribe(listener: (event: SessionChanged) => void): Unsubscribe;
}

export const SessionChangesToken = createToken<SessionChanges>('history.SessionChanges');

/** **Factory** of the subject; a throwing listener is logged and the others still get the event. */
export function createSessionChanges(logger: Logger): SessionChanges {
  const listeners = new Set<(event: SessionChanged) => void>();
  return Object.freeze({
    publish(event: SessionChanged) {
      [...listeners].forEach((listener) => {
        try {
          listener(event);
        } catch (error: unknown) {
          logger.error('A session change listener failed.', {
            change: event.change,
            cause: String(error),
          });
        }
      });
    },
    subscribe(listener: (event: SessionChanged) => void): Unsubscribe {
      const registration = (event: SessionChanged) => listener(event);
      listeners.add(registration);
      return () => {
        listeners.delete(registration);
      };
    },
  });
}
