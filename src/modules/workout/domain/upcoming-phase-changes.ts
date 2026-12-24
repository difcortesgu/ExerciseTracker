import { addDuration, type Instant } from '@shared/domain/instant';

import type { EngineState } from './engine-state';
import { runEnd, stepAt } from './engine-support';
import type { TimelineStep } from './timeline';

/** A phase change the engine will make on its own as time passes (S4-11). */
export type PhaseChange =
  | {
      readonly kind: 'stepStarted';
      readonly at: Instant;
      readonly stepIndex: number;
      readonly step: TimelineStep;
    }
  | { readonly kind: 'finished'; readonly at: Instant };

/**
 * The phase changes ahead of a running workout (S4-11, ADR-007 §5), for the lock-screen
 * notifications: walks the timeline from the running step with the engine's own end rule
 * (`run.startedAt + pausedFor + duration`, each next step starting at the previous end): one change
 * per step start and one for `finished`, strictly increasing, none at or before `now`. Stops after
 * an open-ended (rep-based) step's start, whose end is the user's, at the finish, or at `limit`.
 * Empty when not running (idle, paused, finished): a pause can only happen in the foreground.
 * Timing is not per kind (`step-kind.ts`), so no registry is needed.
 */
export function upcomingPhaseChanges(
  state: EngineState,
  now: Instant,
  limit: number,
): readonly PhaseChange[] {
  const { phase, timeline } = state;
  if (!('run' in phase) || phase.name === 'paused') return [];
  const changes: PhaseChange[] = [];
  let index = phase.run.stepIndex;
  let end = runEnd(stepAt(timeline, index), phase.run);
  while (end !== null && changes.length < limit) {
    index += 1;
    const step = timeline.steps[index];
    if (step === undefined) {
      if (end > now) changes.push(Object.freeze({ kind: 'finished', at: end }));
      break;
    }
    if (end > now) {
      changes.push(Object.freeze({ kind: 'stepStarted', at: end, stepIndex: index, step }));
    }
    end = step.duration === null ? null : addDuration(end, step.duration);
  }
  return Object.freeze(changes);
}
