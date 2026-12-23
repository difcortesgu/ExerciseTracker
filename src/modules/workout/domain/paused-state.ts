import { addDurations } from '@shared/domain/duration';
import { ok } from '@shared/domain/result';

import { evolve, requireActiveRun, stepAt, timeBetween } from './engine-support';
import type { PhaseState } from './phase-states';
import { backFrom, endWorkout, skipFrom } from './step-moves';

/**
 * **State** of a paused step (S3-07): time passing changes nothing but the observed instant (the
 * step's remaining time is frozen). Commands: resume (the run's end moves later by the pause),
 * skip and back (the new step stays paused with its full time), end. Done is not accepted (resume
 * first).
 */
export const PAUSED_STATE: PhaseState = Object.freeze<PhaseState>({
  name: 'paused',
  advance: (state, now) => ({ state: evolve(state, { observedAt: now }), events: [] }),
  handlers: Object.freeze<PhaseState['handlers']>({
    resume: (state, now, context) => {
      const { run, at: pausedAt } = requireActiveRun(state, now);
      const pause = timeBetween(pausedAt, now);
      const resumed = Object.freeze({ ...run, pausedFor: addDurations(run.pausedFor, pause) });
      const { runningPhase } = context.registry.strategyFor(
        stepAt(state.timeline, run.stepIndex).kind,
      );
      return ok({
        state: evolve(state, {
          phase: Object.freeze({ name: runningPhase, run: resumed }),
          observedAt: now,
          pausedTotal: addDurations(state.pausedTotal, pause),
        }),
        events: [{ type: 'WorkoutResumed', at: now, stepIndex: run.stepIndex }],
      });
    },
    skip: skipFrom('paused'),
    back: backFrom('paused'),
    end: endWorkout,
  }),
});
