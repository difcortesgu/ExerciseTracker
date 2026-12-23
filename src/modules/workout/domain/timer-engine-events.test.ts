import {
  aDemoTimeline,
  aRestTimelineStep,
  aRepsWorkStep,
  aTimedWorkStep,
  aTimeline,
} from '@test/builders/timeline.builder';
import { anEngine, at, play, secondsAfterStart, started } from '@test/support/workout-engine';

import type { WorkoutEvent } from './workout-events';

const engine = anEngine();
const demo = aDemoTimeline();

const summary = (events: readonly WorkoutEvent[]) =>
  events.map((event) => {
    const time = secondsAfterStart(event.at);
    switch (event.type) {
      case 'CountdownTick':
        return `${time} tick ${event.secondsLeft} #${event.stepIndex}`;
      case 'StepStarted':
        return `${time} start #${event.stepIndex}`;
      case 'StepCompleted':
        return `${time} ${event.outcome} #${event.stepIndex}`;
      default:
        return `${time} ${event.type}`;
    }
  });

const ticks = (events: readonly WorkoutEvent[]) =>
  summary(events.filter((event) => event.type === 'CountdownTick'));

describe('engine events (S3-09)', () => {
  it('returns the events of a catch-up in time order, each at the instant it happened', () => {
    const { events } = engine.advanceTo(started(engine, demo), at(70));

    expect(summary(events)).toEqual([
      '2 tick 3 #0',
      '3 tick 2 #0',
      '4 tick 1 #0',
      '5 completed #0',
      '5 start #1',
      '42 tick 3 #1',
      '43 tick 2 #1',
      '44 tick 1 #1',
      '45 completed #1',
      '45 start #2',
      '62 tick 3 #2',
      '63 tick 2 #2',
      '64 tick 1 #2',
      '65 completed #2',
      '65 start #3',
    ]);
  });

  it('names the step and the next step when a step starts', () => {
    const { events } = engine.advanceTo(started(engine, demo), at(5));

    expect(events.at(-1)).toEqual({
      type: 'StepStarted',
      at: at(5),
      stepIndex: 1,
      step: demo.steps[1],
      next: demo.steps[2],
    });
  });

  it('has no next step on the last one', () => {
    const { events } = engine.advanceTo(started(engine, aTimeline(aRepsWorkStep())), at(5));

    expect(events.at(-1)).toMatchObject({ type: 'StepStarted', stepIndex: 1, next: null });
  });

  it('reports the time the step ran when it completes', () => {
    const { events } = play(engine, started(engine, demo), [['skip', 12.5]]);

    expect(events.find((event) => event.type === 'StepCompleted' && event.stepIndex === 1)).toEqual(
      {
        type: 'StepCompleted',
        at: at(12.5),
        stepIndex: 1,
        outcome: 'skipped',
        activeDuration: expect.objectContaining({ milliseconds: 7500 }),
      },
    );
  });

  it('finishes with WorkoutFinished last: completed after the last step, ended on End', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 4 }));

    expect(summary(engine.advanceTo(started(engine, timeline), at(30)).events).slice(-3)).toEqual([
      '8 tick 1 #1',
      '9 completed #1',
      '9 WorkoutFinished',
    ]);
    expect(play(engine, started(engine, demo), [['end', 9]]).events.at(-1)).toEqual({
      type: 'WorkoutFinished',
      at: at(9),
      reason: 'ended',
    });
  });
});

describe('3-2-1 countdown ticks (S3-09, A6)', () => {
  it('ticks 3, 2 and 1 once each for a step of exactly 3 s, the 3 at its start', () => {
    const timeline = aTimeline(aRestTimelineStep({ seconds: 3 }));

    expect(ticks(engine.advanceTo(started(engine, timeline), at(20)).events)).toEqual([
      '2 tick 3 #0',
      '3 tick 2 #0',
      '4 tick 1 #0',
      '5 tick 3 #1',
      '6 tick 2 #1',
      '7 tick 1 #1',
    ]);
  });

  it('only ticks what fits a shorter step', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 2 }), aRestTimelineStep({ seconds: 1 }));

    expect(ticks(engine.advanceTo(started(engine, timeline), at(20)).events).slice(3)).toEqual([
      '5 tick 2 #1',
      '6 tick 1 #1',
      '7 tick 1 #2',
    ]);
  });

  it('never ticks during a rep-based step', () => {
    const timeline = aTimeline(aRepsWorkStep());

    expect(ticks(engine.advanceTo(started(engine, timeline), at(600)).events)).toHaveLength(3);
  });

  it('splits ticks between successive advances without repeating or losing one', () => {
    const state = started(engine, demo);
    const first = engine.advanceTo(state, at(2.5));
    const second = engine.advanceTo(first.state, at(5));

    expect(ticks(first.events)).toEqual(['2 tick 3 #0']);
    expect(ticks(second.events)).toEqual(['3 tick 2 #0', '4 tick 1 #0']);
  });

  it('neither repeats nor loses a tick across a pause in the 3-2-1 window', () => {
    const paused = play(engine, started(engine, demo), [['pause', 2.5]]);
    const resumed = play(engine, paused.state, [['resume', 30]]);
    const after = engine.advanceTo(resumed.state, at(40));

    expect(ticks([...paused.events, ...resumed.events])).toEqual(['2 tick 3 #0']);
    expect(ticks(after.events).slice(0, 2)).toEqual(['30.5 tick 2 #0', '31.5 tick 1 #0']);
  });

  it('ticks the start of a step skipped into, also while paused', () => {
    const timeline = aTimeline(aRestTimelineStep({ seconds: 2 }));

    const { events } = play(engine, started(engine, timeline), [
      ['pause', 1],
      ['skip', 1],
    ]);

    expect(summary(events)).toEqual([
      '1 WorkoutPaused',
      '1 skipped #0',
      '1 start #1',
      '1 tick 2 #1',
    ]);
  });
});
