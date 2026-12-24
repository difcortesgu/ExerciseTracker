import type { Unsubscribe } from '@shared/application/subscription';
import { domainError, type DomainError } from '@shared/domain/domain-error';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { FinishReason } from '../../domain/engine-state';
import type { SessionRecord } from '../../domain/session-record';
import type { LoggedField, SetLog, SetLogValues } from '../../domain/set-log';
import type { TimelineExercise } from '../../domain/timeline';
import type { SessionSaveState } from '../session/session-save-state';
import type { LogSetError } from '../workout-errors';

/**
 * A quick workout in progress (S4-15, Q2, ADR-007 §6): no routine and no timer plan, only the
 * elapsed time; exercises are added ad hoc from the library and sets are logged one after another
 * with the S3-10 validation and prefill chain. Observable like `WorkoutSession` (MVVM; the screen
 * uses `useSyncExternalStore(session.subscribe, session.snapshot)`); journaled and resumable
 * (S4-09); saved through `SessionRecorder` with the same `SessionRecord` shape (S4-08).
 * Implemented by core-dev (`create-quick-workout-session.ts`); ui-dev fakes it for screen tests.
 */
export interface QuickWorkoutSession {
  /** The current snapshot; the same object until something changes (ticks update `elapsed`). */
  snapshot(): QuickWorkoutSnapshot;
  subscribe(listener: () => void): Unsubscribe;
  /** Adds an exercise picked from the library (name and tracked metrics as they are now). */
  addExercise(exercise: TimelineExercise): Result<QuickWorkoutSnapshot, QuickWorkoutError>;
  /** Validates and appends the next set of `exerciseId`. */
  logSet(
    exerciseId: ExerciseId,
    values: SetLogValues,
  ): Result<QuickWorkoutSnapshot, QuickWorkoutError | LogSetError>;
  /** Corrects an already logged set (also on the finished summary). */
  editSet(stepIndex: number, values: SetLogValues): Result<QuickWorkoutSnapshot, LogSetError>;
  /** **Finish** (`completed`) or confirmed **End** (`ended`, saved as "Ended early", Q1). */
  finish(reason: FinishReason): Result<QuickWorkoutSnapshot, QuickWorkoutError>;
  /** After `save.status === 'failed'`: tries to save again. */
  retrySave(): void;
  /** Stops the elapsed-time ticker and frees the one-workout slot. Idempotent. */
  dispose(): void;
}

export interface QuickWorkoutSnapshot {
  readonly phase: 'running' | 'finished';
  readonly startedAt: Instant;
  /** Wall time since the start (computed at the last tick), or the total once finished. */
  readonly elapsed: Duration;
  /** In the order they were added. */
  readonly exercises: readonly QuickExerciseEntry[];
  /** Present once finished. */
  readonly record: SessionRecord | null;
  readonly save: SessionSaveState | null;
}

export interface QuickExerciseEntry {
  readonly exercise: TimelineExercise;
  /** The fields its sets ask for (`loggedFieldsOf(trackedMetrics)`). */
  readonly fields: readonly LoggedField[];
  /** Its logged sets in order; `log.origin.stepIndex` identifies a set for `editSet`. */
  readonly sets: readonly SetLog[];
  /** Prefilled values for the next set (previous set, then last session, Q7). */
  readonly nextValues: SetLogValues;
}

/** `logSet` for an exercise that was not added. */
export type UnknownQuickExerciseError = DomainError<'workout.unknownQuickExercise'>;

/** A change after Finish / End (only `editSet` and `retrySave` still work). */
export type QuickWorkoutFinishedError = DomainError<'workout.quickWorkoutFinished'>;

export type QuickWorkoutError = UnknownQuickExerciseError | QuickWorkoutFinishedError;

export const unknownQuickExercise = (exerciseId: ExerciseId): UnknownQuickExerciseError =>
  domainError('workout.unknownQuickExercise', 'This exercise is not part of the workout.', {
    exerciseId,
  });

export const quickWorkoutFinished = (): QuickWorkoutFinishedError =>
  domainError('workout.quickWorkoutFinished', 'The quick workout is already finished.');
