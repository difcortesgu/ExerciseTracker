import type { Instant } from '@shared/domain/instant';
import { ok, type Result } from '@shared/domain/result';

import type { EngineState, PhaseName } from './engine-state';
import { evolve } from './engine-support';
import { PAUSED_STATE } from './paused-state';
import type { CommandNotAllowedError, PlayerCommandType } from './player-commands';
import { RUNNING_STATE } from './running-state';
import type { StepKindRegistry } from './step-kind';
import { startStep, then } from './step-moves';
import type { Transition } from './timer-engine';
import type { EngineStep } from './timeline';

/**
 * **State pattern** (S3-06, ADR-002 §3, ADR-006 §T1): one State object per phase (`idle`,
 * running — shared by `countdown`, `work`, `rest` —, `paused`, `finished`) that knows which
 * commands it accepts and how time passes in it. The engine looks the State up by
 * `state.phase.name` in a `Record<PhaseName, PhaseState>`; there is no `switch` over
 * phase × command. A command missing from `handlers` is `workout.commandNotAllowed`.
 *
 * The idle and finished States live here; the running and paused States in `running-state.ts` and
 * `paused-state.ts`.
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

/** Before `start`: nothing happens as time passes; `start` begins the countdown (S3-06). */
export const IDLE_STATE: PhaseState = Object.freeze<PhaseState>({
  name: 'idle',
  advance: (state) => ({ state, events: [] }),
  handlers: Object.freeze<PhaseState['handlers']>({
    start: (state, now, context) =>
      ok(
        then(
          {
            state: evolve(state, { startedAt: now, observedAt: now }),
            events: [{ type: 'WorkoutStarted', at: now }],
          },
          (begun) => startStep(begun, 0, now, 'running', context),
        ),
      ),
  }),
});

/** After the end: time passes without any effect and no command is accepted (S3-07). */
export const FINISHED_STATE: PhaseState = Object.freeze<PhaseState>({
  name: 'finished',
  advance: (state, now) => ({ state: evolve(state, { observedAt: now }), events: [] }),
  handlers: Object.freeze<PhaseState['handlers']>({}),
});

/** The State of each phase; the three running phases share one State. */
export const PHASE_STATES: Readonly<Record<PhaseName, PhaseState>> = Object.freeze({
  idle: IDLE_STATE,
  countdown: RUNNING_STATE,
  work: RUNNING_STATE,
  rest: RUNNING_STATE,
  paused: PAUSED_STATE,
  finished: FINISHED_STATE,
});
