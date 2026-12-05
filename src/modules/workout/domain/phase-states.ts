import type { Instant } from '@shared/domain/instant';
import type { Result } from '@shared/domain/result';

import type { EngineState, PhaseName } from './engine-state';
import type { CommandNotAllowedError, PlayerCommandType } from './player-commands';
import type { StepKindRegistry } from './step-kind';
import type { Transition } from './timer-engine';
import type { EngineStep } from './timeline';

/**
 * **State pattern** (S3-06, ADR-002 §3, ADR-006 §T1): one State object per phase (`idle`,
 * running — shared by `countdown`, `work`, `rest` —, `paused`, `finished`) that knows which
 * commands it accepts and how time passes in it. The engine looks the State up by
 * `state.phase.name` in a `Record<PhaseName, PhaseState>`; there is no `switch` over
 * phase × command. A command missing from `handlers` is `workout.commandNotAllowed`.
 *
 * Phase 2 (core-dev, test-first): the State objects and the `PHASE_STATES` record in this file
 * (split into one file per State if it grows past ~250 lines).
 */

/** What a State needs besides the state itself. */
export interface PhaseContext {
  readonly registry: StepKindRegistry;
}

export type CommandHandler = <S extends EngineStep>(
  state: EngineState<S>,
  now: Instant,
  context: PhaseContext,
) => Result<Transition<S>, CommandNotAllowedError>;

export interface PhaseState {
  readonly name: PhaseName | 'running';
  /** Accepted commands; the state is already advanced to `now` when a handler runs. */
  readonly handlers: Readonly<Partial<Record<PlayerCommandType, CommandHandler>>>;
  /** How time passes in this phase (running: hand over ended steps; others: nothing changes). */
  advance<S extends EngineStep>(
    state: EngineState<S>,
    now: Instant,
    context: PhaseContext,
  ): Transition<S>;
}
