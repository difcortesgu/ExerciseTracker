import { createToken } from '@shared/application/di/token';
import type { DomainError } from '@shared/domain/domain-error';
import type { Duration } from '@shared/domain/duration';
import type { SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { JournalCorruptError, JournalStorageError } from '../ports/journal-store';
import type { QuickWorkoutSession } from '../quick/quick-workout-session';
import type { SessionSaveFailedError } from '../session/session-save-state';
import type { WorkoutAlreadyRunningError } from '../workout-errors';
import type { WorkoutSession } from '../session/workout-session';

/**
 * Resume after the process was killed (S4-09, S4-19, Q6, ADR-007 §3). At app start presentation
 * asks `FindResumableWorkout`; a fresh journal (≤ 12 h, `RESUME_LIMIT`) offers Resume / Discard,
 * a stale one offers "Save as ended early" (`SaveInterruptedWorkout`) / Discard. All four use
 * cases never reject.
 */
export interface ResumableWorkout {
  readonly kind: 'timed' | 'quick';
  /** `null` for a quick workout ("Quick workout"). */
  readonly routineName: string | null;
  readonly startedAt: Instant;
  /** Wall time since the start, at the check (the workout's time kept running). */
  readonly elapsed: Duration;
  /** Older than `RESUME_LIMIT`: not resumable, only saved as ended early or discarded. */
  readonly stale: boolean;
}

export type ResumeJournalError = JournalStorageError | JournalCorruptError;

/** `null` when there is no journal. A corrupt journal is an error; `DiscardWorkout` removes it. */
export type FindResumableWorkout = () => Promise<
  Result<ResumableWorkout | null, ResumeJournalError>
>;

/** The resumed session, for the player (timed) or the quick workout screen. */
export type ResumedWorkout =
  | { readonly kind: 'timed'; readonly session: WorkoutSession }
  | { readonly kind: 'quick'; readonly session: QuickWorkoutSession };

/** There is no journal to resume or save. */
export type NoJournalError = DomainError<'workout.noJournal'>;

/** The journal is older than `RESUME_LIMIT` (use `SaveInterruptedWorkout`). */
export type StaleJournalError = DomainError<'workout.journalStale'>;

export type ResumeWorkoutError =
  ResumeJournalError | NoJournalError | StaleJournalError | WorkoutAlreadyRunningError;

/**
 * Replays the journal at `clock.now()` (`TimerEngine.replay` + `advanceTo`, set logs, quick
 * entries), takes the one-workout slot and re-plans notifications on the next background.
 */
export type ResumeWorkout = () => Promise<Result<ResumedWorkout, ResumeWorkoutError>>;

/** Removes the journal and cancels pending notifications. */
export type DiscardWorkout = () => Promise<Result<void, JournalStorageError>>;

/**
 * A stale journal: builds the record as ended early at the last journaled instant, saves it
 * through `SessionRecorder`, then removes the journal (kept on a save failure).
 */
export type SaveInterruptedWorkout = () => Promise<
  Result<SessionId, ResumeJournalError | NoJournalError | SessionSaveFailedError>
>;

export const FindResumableWorkoutToken = createToken<FindResumableWorkout>(
  'workout.FindResumableWorkout',
);
export const ResumeWorkoutToken = createToken<ResumeWorkout>('workout.ResumeWorkout');
export const DiscardWorkoutToken = createToken<DiscardWorkout>('workout.DiscardWorkout');
export const SaveInterruptedWorkoutToken = createToken<SaveInterruptedWorkout>(
  'workout.SaveInterruptedWorkout',
);
