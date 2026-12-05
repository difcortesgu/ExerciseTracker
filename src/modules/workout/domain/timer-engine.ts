import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { EngineState, StepTiming } from './engine-state';
import type {
  CommandLog,
  CommandNotAllowedError,
  PlayerCommand,
  PlayerCommandType,
} from './player-commands';
import type { EngineStep, Timeline, TimelineStep } from './timeline';
import type { WorkoutEvent } from './workout-events';

/** The new state and the events the transition produced, in time order (S3-06, S3-09). */
export interface Transition<S extends EngineStep = TimelineStep> {
  readonly state: EngineState<S>;
  readonly events: readonly WorkoutEvent<S>[];
}

/**
 * The timestamp-based timer engine (S3-06 to S3-09, ADR-002, ADR-006 §T1): pure functions of
 * `(state, command, now)`; it never reads a clock or a timer. Built once with the step-kind
 * registry: `createTimerEngine(registry: StepKindRegistry): TimerEngine` (Phase 2, core-dev,
 * `timer-engine.ts`); the phase behaviour lives in the **State** objects of `phase-states.ts`.
 *
 * Rules every implementation honours:
 * - `apply` first advances to `now` (`advanceTo`), then lets the current phase's State handle the
 *   command; so replaying the log (`advanceTo(at)` then `apply(command, at)` per entry) equals the
 *   incremental state (property-tested).
 * - A timed step that started at `s` (plus its pauses) with duration `d` hands over at exactly
 *   `s + d + paused`, not at `now`; one `advanceTo` catches up through every step that ended,
 *   stopping at the step running at `now`, at an open-ended step, or at `finished`.
 * - `advanceTo(state, t)` twice equals once; advancing to `t1` then `t2` gives the same state as
 *   advancing straight to `t2` (events are split, never duplicated or lost).
 */
export interface TimerEngine {
  /** A new idle state over `timeline` (empty command log). */
  idle<S extends EngineStep>(timeline: Timeline<S>): EngineState<S>;
  /** Applies one command at `now`; `err` leaves the state unchanged (S3-07). */
  apply<S extends EngineStep>(
    state: EngineState<S>,
    command: PlayerCommand,
    now: Instant,
  ): Result<Transition<S>, CommandNotAllowedError>;
  /** Resolves every timed step that ended up to `now` (catch-up after a gap, S3-15). */
  advanceTo<S extends EngineStep>(state: EngineState<S>, now: Instant): Transition<S>;
  /** Rebuilds the state from the command log (Sprint 4 restores a persisted session with it). */
  replay<S extends EngineStep>(
    timeline: Timeline<S>,
    log: CommandLog,
  ): Result<EngineState<S>, CommandNotAllowedError>;
  /** Commands the current phase accepts; `done` only on a step whose kind completes on Done. */
  allowedCommands<S extends EngineStep>(state: EngineState<S>): ReadonlySet<PlayerCommandType>;
  /** Remaining / elapsed time of the current step at `now` (pauses excluded). */
  timing<S extends EngineStep>(state: EngineState<S>, now: Instant): StepTiming;
  /**
   * Progress 0–1 at `now` (S3-08, A4): (completed played steps + elapsed fraction of the current
   * timed step) / played step count; open-ended steps count 0 until done; 1 when `completed`.
   */
  progress<S extends EngineStep>(state: EngineState<S>, now: Instant): number;
}
