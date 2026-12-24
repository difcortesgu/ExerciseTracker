import * as fc from 'fast-check';

import { aCommandScript } from '@test/builders/engine-script.arbitrary';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import { anEngine, runScript } from '@test/support/workout-engine';

import { EMPTY_LAST_SESSION } from './last-session-logs';
import { EMPTY_SET_LOG_BOOK, recordEvent, type SetLogBook } from './set-log-book';
import { DEFAULT_PREFILL_CHAIN } from './set-log-prefill';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from './step-kind';
import type { Timeline } from './timeline';
import type { WorkoutEvent } from './workout-events';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
const engine = anEngine();

const bookAfter = (timeline: Timeline, events: readonly WorkoutEvent[]): SetLogBook =>
  events.reduce(
    (book, event) =>
      recordEvent(
        book,
        event,
        {
          timeline,
          registry,
          prefillChain: DEFAULT_PREFILL_CHAIN,
          lastSession: EMPTY_LAST_SESSION,
        },
        true,
      ),
    EMPTY_SET_LOG_BOOK,
  );

type StepCompleted = Extract<WorkoutEvent, { readonly type: 'StepCompleted' }>;

/** The last completion of each step that needs a set log, by step index. */
const lastCompletions = (timeline: Timeline, events: readonly WorkoutEvent[]) =>
  new Map(
    events
      .filter((event): event is StepCompleted => event.type === 'StepCompleted')
      .filter((event) => {
        const step = timeline.steps[event.stepIndex];
        return step !== undefined && registry.strategyFor(step.kind).needsSetLog;
      })
      .map((event) => [event.stepIndex, event] as const),
  );

describe('set-log book properties (S4-03)', () => {
  it('keeps exactly one log per completed work step, in timeline order', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const { events } = runScript(engine, timeline, script);

        const indexes = bookAfter(timeline, events).entries.map((entry) => entry.stepIndex);

        expect(indexes).toEqual(
          [...lastCompletions(timeline, events).keys()].sort((a, b) => a - b),
        );
      }),
    );
  });

  it('lets the latest completion of a step win after Back', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const { events } = runScript(engine, timeline, script);
        const book = bookAfter(timeline, events);

        lastCompletions(timeline, events).forEach((event, stepIndex) => {
          const log = book.entries.find((entry) => entry.stepIndex === stepIndex)?.log;
          expect(log?.completedAt).toBe(event.at);
          expect(log?.status).toBe(event.outcome);
        });
      }),
    );
  });
});
