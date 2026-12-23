import type { Instant } from '@shared/domain/instant';
import { err, ok } from '@shared/domain/result';

import { ticksBetween } from './countdown-ticks';
import type { EngineState } from './engine-state';
import { activeTime, evolve, requireActiveRun, runEnd, stepAt } from './engine-support';
import type { PhaseContext, PhaseState } from './phase-states';
import { commandNotAllowed } from './player-commands';
import { backFrom, completeRun, endWorkout, skipFrom, startStep, then } from './step-moves';
import type { Transition } from './timer-engine';
import type { EngineStep } from './timeline';

/**
 * **State** of a running step (S3-06, S3-07), shared by the `countdown`, `work` and `rest` phases
 * (the phase name comes from the step kind's Strategy). Time passing hands a timed step over at
 * its exact end instant, again and again, until the step running at `now`, an open-ended step, or
 * the end; commands: pause, skip, back, done (only kinds that complete on Done), end.
 */

/** Hands over every timed step that ended by `now`; stops at the step running at `now`. */
function handOver<S extends EngineStep>(
  state: EngineState<S>,
  now: Instant,
  context: PhaseContext,
): Transition<S> {
  const { run, observedAt } = requireActiveRun(state, now);
  const step = stepAt(state.timeline, run.stepIndex);
  const ticked = { step, run, strategy: context.registry.strategyFor(step.kind) };
  const end = runEnd(step, run);
  if (end === null || end > now) {
    return {
      state: evolve(state, { observedAt: now }),
      events: ticksBetween(ticked, observedAt, now),
    };
  }
  const ended = then({ state, events: ticksBetween(ticked, observedAt, end) }, (current) =>
    completeRun(current, run, 'completed', end, activeTime(run, end)),
  );
  const next = then(ended, (current) =>
    startStep(current, run.stepIndex + 1, end, 'running', context),
  );
  return next.state.phase.name === 'finished'
    ? then(next, (finished) => ({ state: evolve(finished, { observedAt: now }), events: [] }))
    : then(next, (running) => handOver(running, now, context));
}

export const RUNNING_STATE: PhaseState = Object.freeze<PhaseState>({
  name: 'running',
  advance: handOver,
  handlers: Object.freeze<PhaseState['handlers']>({
    pause: (state, now) => {
      const { run } = requireActiveRun(state, now);
      return ok({
        state: evolve(state, { phase: Object.freeze({ name: 'paused', run, pausedAt: now }) }),
        events: [{ type: 'WorkoutPaused', at: now, stepIndex: run.stepIndex }],
      });
    },
    done: (state, now, context) => {
      const { run } = requireActiveRun(state, now);
      const step = stepAt(state.timeline, run.stepIndex);
      if (!context.registry.strategyFor(step.kind).completesOnDone) {
        return err(commandNotAllowed('done', state.phase.name));
      }
      return ok(
        then(completeRun(state, run, 'completed', now, activeTime(run, now)), (completed) =>
          startStep(completed, run.stepIndex + 1, now, 'running', context),
        ),
      );
    },
    skip: skipFrom('running'),
    back: backFrom('running'),
    end: endWorkout,
  }),
});
