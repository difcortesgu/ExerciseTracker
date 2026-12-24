import type { Duration } from '@shared/domain/duration';
import type { RoutineId, SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';

import type { FinishReason } from './engine-state';
import type { SetLog } from './set-log';

/**
 * The saved form of one workout (ADR-007 §1, S4-06): one shape for the summary, the history and
 * quick workouts (DoD item 4). Built by `buildSessionRecord` (S4-06, core-dev, added to this file)
 * from a finished timed workout or a finished quick workout; stored by `history`.
 *
 * Named `SessionRecord` (not `WorkoutSession`, which is the active application object, ADR-006 §3).
 * It replaces Sprint 3's in-memory `WorkoutRecord` (S4-06/S4-20).
 */
export interface SessionRecord {
  readonly id: SessionId;
  /** Snapshot of the routine as played; `null` for a quick workout (no routine). */
  readonly routine: SessionRoutine | null;
  readonly startedAt: Instant;
  /** For a workout that finished in the background: the last step's end, not the return (S3-15). */
  readonly endedAt: Instant;
  /** `ended` = "Ended early" in the history (Q1). */
  readonly endReason: FinishReason;
  readonly durations: SessionDurations;
  /**
   * Every set log in the order it was played; one per timeline step (timed) or per logged set
   * (quick). PLAN §3 SetLog field names, canonical units (ADR-006 §7). `origin.stepIndex` is the
   * log's key inside its session (history edits and deletes use it).
   */
  readonly setLogs: readonly SetLog[];
}

/** The routine a session was played from, as it was then (it may be renamed or deleted later). */
export interface SessionRoutine {
  readonly id: RoutineId;
  readonly name: string;
}

/**
 * Measured times. `active` = `total` − paused time. `work` / `rest` split the active time by phase
 * (ADR-006 §1 totals); `null` for a quick workout, which has no timer plan (Q2).
 */
export interface SessionDurations {
  readonly total: Duration;
  readonly active: Duration;
  readonly work: Duration | null;
  readonly rest: Duration | null;
}
