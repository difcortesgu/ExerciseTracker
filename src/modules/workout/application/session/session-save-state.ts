import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { SessionId } from '@shared/domain/ids';

/**
 * Saving the finished workout through `SessionRecorder` (S4-08, ADR-007 §2), as shown by the
 * summary (S4-20) and the quick workout screen (S4-18). `null` on the snapshot until the workout
 * finished. `failed` keeps the journal; `retrySave()` on the session tries again.
 */
export type SessionSaveState =
  | { readonly status: 'saving' }
  | { readonly status: 'saved'; readonly sessionId: SessionId }
  | { readonly status: 'failed'; readonly error: SessionSaveFailedError };

/** The recorder returned an error; `details.cause` is its code (e.g. `history.storage`). */
export type SessionSaveFailedError = DomainError<'workout.sessionSaveFailed'>;

export const sessionSaveFailed = (cause: DomainError): SessionSaveFailedError =>
  domainError('workout.sessionSaveFailed', 'The workout could not be saved.', {
    cause: cause.code,
  });
