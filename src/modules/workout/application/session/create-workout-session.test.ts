import { describeWorkoutSessionContract } from '@test/contracts/workout/workout-session.contract';
import { seconds } from '@test/builders/builder-support';
import { flushPromises } from '@test/support/flush-promises';
import { at } from '@test/support/workout-engine';
import {
  aSessionTimeline,
  aWorkoutSessionFixture,
  SESSION_STEPS,
} from '@test/support/workout-session-fixture';

import { toSeconds } from '@shared/domain/duration';

import type { WorkoutSnapshot } from './workout-snapshot';

const remaining = ({ timing }: WorkoutSnapshot): number | null =>
  timing.mode === 'countdown' ? toSeconds(timing.remaining) : null;

describeWorkoutSessionContract('createWorkoutSession', () => {
  const fixture = aWorkoutSessionFixture();
  const session = fixture.start();
  return { session, change: () => fixture.tickAfter(1) };
});

describe('createWorkoutSession: start', () => {
  it('starts at clock.now() with the lead-in countdown and "Next: Pushups"', () => {
    const fixture = aWorkoutSessionFixture();
    const timeline = aSessionTimeline();

    const snapshot = fixture.start().snapshot();

    expect(snapshot).toMatchObject({
      routineName: 'Demo circuit',
      phase: 'countdown',
      current: timeline.steps[SESSION_STEPS.countdown],
      next: timeline.steps[SESSION_STEPS.pushupsSet1],
      position: null,
      progress: 0,
      logSheet: null,
      setLogs: [],
      record: null,
      save: null,
      backgroundCues: 'off',
      notices: [],
    });
    expect(remaining(snapshot)).toBe(5);
    expect([...snapshot.allowedCommands].sort()).toEqual(['back', 'end', 'pause', 'skip']);
  });

  it('publishes the start events, starts the ticker and watches the app state', async () => {
    const fixture = aWorkoutSessionFixture();

    fixture.start();
    await flushPromises();

    expect(fixture.cues.eventTypes.slice(0, 2)).toEqual(['WorkoutStarted', 'StepStarted']);
    expect(fixture.cues.deliveries[0]?.context).toEqual({ now: at(0) });
    expect(fixture.ticker.isRunning).toBe(true);
    expect(fixture.lifecycle.listenerCount).toBe(1);
  });

  it('shows the lock-screen cue status it was started with', () => {
    const fixture = aWorkoutSessionFixture({ backgroundCues: 'on' });

    expect(fixture.start().snapshot().backgroundCues).toBe('on');
  });

  it('shows the notices it was started with', () => {
    const fixture = aWorkoutSessionFixture({ notices: ['voiceUnavailable'] });

    expect(fixture.start().snapshot().notices).toEqual(['voiceUnavailable']);
  });
});

describe('createWorkoutSession: commands', () => {
  it('applies a command at clock.now(), publishes its events and notifies listeners', async () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    const listener = jest.fn();
    session.subscribe(listener);
    fixture.elapse(2);

    const result = session.dispatch({ type: 'pause' });
    await flushPromises();

    expect(result).toEqual({ ok: true, value: session.snapshot() });
    expect(session.snapshot().phase).toBe('paused');
    expect(remaining(session.snapshot())).toBe(3);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(fixture.cues.deliveries.at(-1)).toMatchObject({
      event: { type: 'WorkoutPaused', at: at(2) },
      context: { now: at(2) },
    });
  });

  it('answers a command the phase does not allow with an error and changes nothing', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    const before = session.snapshot();
    const listener = jest.fn();
    session.subscribe(listener);

    const result = session.dispatch({ type: 'done' });

    expect(result.ok || result.error.code).toBe('workout.commandNotAllowed');
    expect(session.snapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('createWorkoutSession: display ticks', () => {
  it('advances to clock.now() on each tick and redraws', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();

    fixture.tickAfter(1.5);

    expect(remaining(session.snapshot())).toBe(3.5);
  });

  it('keeps the same snapshot when a tick comes without time passing', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    const before = session.snapshot();
    const listener = jest.fn();
    session.subscribe(listener);

    fixture.ticker.tick();

    expect(session.snapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps the same snapshot on ticks while paused', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    session.dispatch({ type: 'pause' });
    const paused = session.snapshot();
    const listener = jest.fn();
    session.subscribe(listener);

    fixture.tickAfter(10);

    expect(session.snapshot()).toBe(paused);
    expect(listener).not.toHaveBeenCalled();
  });

  it('redraws the elapsed time of a rep-based step on each tick', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(110);
    const before = session.snapshot();

    fixture.tickAfter(1);

    expect(session.snapshot()).not.toBe(before);
    expect(session.snapshot().timing).toEqual({ mode: 'elapsed', elapsed: seconds(6) });
  });

  it('a late tick catches up through every step that ended, never more', async () => {
    const fixture = aWorkoutSessionFixture();
    const timeline = aSessionTimeline();
    const session = fixture.start();

    fixture.tickAfter(50);
    await flushPromises();

    expect(session.snapshot()).toMatchObject({
      phase: 'rest',
      current: timeline.steps[SESSION_STEPS.rest],
      next: timeline.steps[SESSION_STEPS.pushupsSet2],
      position: { number: 2, of: 5 },
    });
    expect(remaining(session.snapshot())).toBe(15);
    expect(fixture.cues.eventTypes.filter((type) => type === 'StepStarted')).toHaveLength(3);
  });
});

describe('createWorkoutSession: finishing', () => {
  it('ends early with a record and stops the ticker', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(20);

    session.dispatch({ type: 'end' });

    const { record, phase, current, next, position } = session.snapshot();
    expect({ phase, current, next, position }).toEqual({
      phase: 'finished',
      current: null,
      next: null,
      position: null,
    });
    expect(record).toMatchObject({
      id: 'session-1',
      routine: { id: 'demo', name: 'Demo circuit' },
      startedAt: at(0),
      endedAt: at(20),
      endReason: 'ended',
    });
    expect(record && toSeconds(record.durations.total)).toBe(20);
    expect(record && toSeconds(record.durations.active)).toBe(20);
    expect(record?.durations.work && toSeconds(record.durations.work)).toBe(0);
    expect(fixture.ticker.isRunning).toBe(false);
  });

  it('completes after the last step with the time totals and every set log', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(110);
    session.dispatch({ type: 'done' });

    fixture.tickAfter(10);

    const { record } = session.snapshot();
    expect(record?.endReason).toBe('completed');
    expect(record?.endedAt).toBe(at(120));
    expect(record?.setLogs.map((log) => log.origin.stepIndex)).toEqual([
      SESSION_STEPS.pushupsSet1,
      SESSION_STEPS.pushupsSet2,
      SESSION_STEPS.squats,
    ]);
    expect(record?.durations.work && toSeconds(record.durations.work)).toBe(85);
    expect(record?.durations.rest && toSeconds(record.durations.rest)).toBe(30);
  });
});

describe('createWorkoutSession: record id', () => {
  it('treats an empty id from the generator as a programmer error', () => {
    const session = aWorkoutSessionFixture({ idGenerator: { next: () => '' } }).start();

    expect(() => session.dispatch({ type: 'end' })).toThrow(/empty session id/);
  });
});

describe('createWorkoutSession: retrying the save', () => {
  it('changes nothing while no save has failed', () => {
    const session = aWorkoutSessionFixture().start();
    const before = session.snapshot();

    session.retrySave();

    expect(session.snapshot()).toBe(before);
  });
});
