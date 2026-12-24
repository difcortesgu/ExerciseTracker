import { toMilliseconds, type Duration } from '@shared/domain/duration';
import type { RoutineId, SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';

import type { EngineState, FinishReason } from './engine-state';
import { millisecondsOf, timeBetween } from './engine-support';
import type { SetLog } from './set-log';
import type { StepKindRegistry } from './step-kind';
import type { EngineStep } from './timeline';
import { workoutTotals } from './workout-totals';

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

/** What a finished timed workout is saved from (S4-06). */
export interface TimedSessionInput<S extends EngineStep = EngineStep> {
  readonly id: SessionId;
  readonly routine: SessionRoutine;
  /** The engine state of the run; must be `finished` (programmer error otherwise). */
  readonly state: EngineState<S>;
  readonly registry: StepKindRegistry;
  /** The set-log book's logs in timeline order. */
  readonly setLogs: readonly SetLog[];
}

/**
 * **Factory** of the record of a finished timed workout (S4-06): instants and end reason from the
 * engine's `finished` phase, durations from `workoutTotals` (active = total − paused), the set logs
 * as they are (no reshaping, ADR-006 §7). Frozen.
 */
export function buildSessionRecord<S extends EngineStep>(
  input: TimedSessionInput<S>,
): SessionRecord {
  const { phase, startedAt } = input.state;
  if (phase.name !== 'finished' || startedAt === null) {
    throw new Error(`A session record needs a finished workout (${phase.name}).`);
  }
  const totals = workoutTotals(input.state, input.registry);
  return Object.freeze({
    id: input.id,
    routine: Object.freeze({ ...input.routine }),
    startedAt,
    endedAt: phase.at,
    endReason: phase.reason,
    durations: Object.freeze({
      total: totals.total,
      active: millisecondsOf(toMilliseconds(totals.total) - toMilliseconds(totals.paused)),
      work: totals.work,
      rest: totals.rest,
    }),
    setLogs: Object.freeze([...input.setLogs]),
  });
}

/** What a finished quick workout is saved from (S4-15). */
export interface QuickSessionInput {
  readonly id: SessionId;
  readonly startedAt: Instant;
  readonly endedAt: Instant;
  readonly endReason: FinishReason;
  readonly setLogs: readonly SetLog[];
}

/**
 * **Factory** of the record of a quick workout (S4-15, Q2): no routine and no timer plan, so the
 * whole wall time is active and there is no work/rest split. Frozen.
 */
export function buildQuickSessionRecord(input: QuickSessionInput): SessionRecord {
  const total = timeBetween(input.startedAt, input.endedAt);
  return Object.freeze({
    id: input.id,
    routine: null,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    endReason: input.endReason,
    durations: Object.freeze({ total, active: total, work: null, rest: null }),
    setLogs: Object.freeze([...input.setLogs]),
  });
}
