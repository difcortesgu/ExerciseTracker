import { toSeconds } from '@shared/domain/duration';
import { AMRAP_KIND, anAmrapStep, type AmrapStep } from '@test/builders/amrap-step.builder';
import {
  aDemoTimeline,
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimeline,
} from '@test/builders/timeline.builder';
import { anEngine, at, play, secondsAfterStart, started } from '@test/support/workout-engine';
import { unwrap } from '@test/support/unwrap';

import type { Phase } from './engine-state';
import type { Timeline } from './timeline';

const engine = anEngine();
const demo = aDemoTimeline();

const runOf = (state: { readonly phase: Phase }) => ('run' in state.phase ? state.phase.run : null);

describe('TimerEngine: idle and start (S3-06)', () => {
  it('builds an idle state with an empty command log', () => {
    const idle = engine.idle(demo);

    expect(idle).toEqual({
      timeline: demo,
      phase: { name: 'idle' },
      startedAt: null,
      observedAt: null,
      commandLog: [],
      completions: [],
      pausedTotal: expect.objectContaining({ milliseconds: 0 }),
    });
    expect(Object.isFrozen(idle)).toBe(true);
  });

  it('starts with the countdown at t0 and records the command', () => {
    const { state, events } = unwrap(engine.apply(engine.idle(demo), { type: 'start' }, at(0)));

    expect(state.phase).toEqual({
      name: 'countdown',
      run: { stepIndex: 0, startedAt: at(0), pausedFor: expect.anything() },
    });
    expect(state.startedAt).toBe(at(0));
    expect(state.commandLog).toEqual([{ command: { type: 'start' }, at: at(0) }]);
    expect(events).toEqual([
      { type: 'WorkoutStarted', at: at(0) },
      { type: 'StepStarted', at: at(0), stepIndex: 0, step: demo.steps[0], next: demo.steps[1] },
    ]);
  });

  it('does nothing while idle when time passes', () => {
    const idle = engine.idle(demo);

    expect(engine.advanceTo(idle, at(30))).toEqual({ state: idle, events: [] });
  });

  it('finishes at once a timeline without any step', () => {
    const empty: Timeline = { steps: [] };

    expect(started(engine, empty).phase).toEqual({
      name: 'finished',
      reason: 'completed',
      at: at(0),
    });
  });
});

describe('TimerEngine: advanceTo (S3-06)', () => {
  it('starts the next step exactly when the previous one ends, not at now', () => {
    const { state } = engine.advanceTo(started(engine, demo), at(7.3));

    expect(state.phase.name).toBe('work');
    expect(runOf(state)).toMatchObject({ stepIndex: 1, startedAt: at(5) });
    expect(state.observedAt).toBe(at(7.3));
  });

  it('catches up a long gap in one call and stops at the first rep-based step', () => {
    const { state } = engine.advanceTo(started(engine, demo), at(180));

    expect(runOf(state)).toMatchObject({ stepIndex: 3, startedAt: at(65) });
    expect(state.completions.map((c) => [c.stepIndex, secondsAfterStart(c.endedAt)])).toEqual([
      [0, 5],
      [1, 45],
      [2, 65],
    ]);
    expect(state.completions.map((c) => toSeconds(c.activeDuration))).toEqual([5, 40, 20]);
  });

  it('stops at the step running at now', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 10 }), aRestTimelineStep({ seconds: 5 }));

    const { state } = engine.advanceTo(started(engine, timeline), at(17));

    expect(state.phase.name).toBe('rest');
    expect(runOf(state)).toMatchObject({ stepIndex: 2, startedAt: at(15) });
  });

  it('finishes as completed at the end instant of the last step', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 10 }), aRestTimelineStep({ seconds: 5 }));

    const { state } = engine.advanceTo(started(engine, timeline), at(100));

    expect(state.phase).toEqual({ name: 'finished', reason: 'completed', at: at(20) });
    expect(state.observedAt).toBe(at(100));
  });

  it('never goes back in time', () => {
    const later = engine.advanceTo(started(engine, demo), at(10)).state;

    expect(engine.advanceTo(later, at(2))).toEqual({ state: later, events: [] });
  });

  it('never reads the real clock', () => {
    const realNow = jest.spyOn(Date, 'now');

    engine.advanceTo(started(engine, demo), at(500));

    expect(realNow).not.toHaveBeenCalled();
    realNow.mockRestore();
  });
});

describe('TimerEngine: timing (S3-06)', () => {
  it('counts a timed step down from its duration', () => {
    expect(engine.timing(started(engine, demo), at(2))).toEqual({
      mode: 'countdown',
      remaining: expect.objectContaining({ milliseconds: 3000 }),
      elapsed: expect.objectContaining({ milliseconds: 2000 }),
      total: expect.objectContaining({ milliseconds: 5000 }),
    });
  });

  it('computes the step at now, also when the state was not advanced yet', () => {
    const timing = engine.timing(started(engine, demo), at(15));

    expect(timing.mode === 'countdown' && toSeconds(timing.remaining)).toBe(30);
  });

  it('counts a rep-based step up', () => {
    const timeline = aTimeline(aRepsWorkStep());

    expect(engine.timing(started(engine, timeline), at(12.5))).toEqual({
      mode: 'elapsed',
      elapsed: expect.objectContaining({ milliseconds: 7500 }),
    });
  });

  it('freezes the time of a paused step and excludes pauses after resuming', () => {
    const paused = started(engine, demo, [['pause', 10]]);
    const resumed = started(engine, demo, [
      ['pause', 10],
      ['resume', 70],
    ]);

    expect(engine.timing(paused, at(60))).toEqual(engine.timing(paused, at(10)));
    const timing = engine.timing(resumed, at(75));
    expect(timing.mode === 'countdown' && toSeconds(timing.remaining)).toBe(30);
  });

  it('has no time while idle or finished', () => {
    expect(engine.timing(engine.idle(demo), at(1))).toEqual({ mode: 'none' });
    expect(engine.timing(started(engine, demo, [['end', 3]]), at(4))).toEqual({ mode: 'none' });
  });
});

describe('TimerEngine: extra step kinds (S3-04)', () => {
  const amrapEngine = anEngine(AMRAP_KIND);
  const timeline: Timeline<AmrapStep> = { steps: [anAmrapStep(30), anAmrapStep(30)] };

  it('plays a kind registered only in the test registry', () => {
    const { state } = play(amrapEngine, amrapEngine.idle(timeline), [
      ['start', 0],
      ['done', 12],
    ]);

    expect(state.completions).toEqual([expect.objectContaining({ outcome: 'completed' })]);
    expect(amrapEngine.advanceTo(state, at(100)).state.phase.name).toBe('finished');
  });

  it('refuses a timeline with an unregistered kind (programmer error)', () => {
    expect(() => engine.apply(engine.idle(timeline), { type: 'start' }, at(0))).toThrow(/amrap/);
  });
});
