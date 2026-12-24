import type { Logger } from '@shared/application/logger';
import type { Instant } from '@shared/domain/instant';

import { recordEvent, type SetLogBook, type SetLogRules } from '../../domain/set-log-book';
import type { WorkoutEvent } from '../../domain/workout-events';
import { isStaleEvent } from '../cues/stale-events';
import type { AudioCuePlayer } from '../ports/audio-cue-player';

import type { SessionEvent, SessionLifecycleEvent } from './session-events';
import { STALE_CUE_THRESHOLD } from './workout-timing';

/** The events into the book; a stale completion (catch-up) opens no log sheet (S3-19). */
export const recordAll = (
  book: SetLogBook,
  events: readonly WorkoutEvent[],
  rules: SetLogRules,
  now: Instant,
): SetLogBook =>
  events.reduce(
    (current, event) =>
      recordEvent(current, event, rules, !isStaleEvent(event, { now }, STALE_CUE_THRESHOLD)),
    book,
  );

export const lifecycleEvent = (type: SessionLifecycleEvent['type'], at: Instant): SessionEvent =>
  Object.freeze({ type, at });

/** After the pending deliveries: frees the loaded sounds; never rejects (ADR-006 D7, M1). */
export const releaseSounds = (
  delivery: Promise<void>,
  audio: AudioCuePlayer,
  logger: Logger,
): Promise<void> =>
  delivery
    .then(() => audio.release())
    .then(
      (released) => {
        if (!released.ok) {
          logger.warn('The workout sounds could not be released.', { code: released.error.code });
        }
      },
      (error: unknown) => {
        logger.error('The workout sounds could not be released.', { cause: String(error) });
      },
    );
