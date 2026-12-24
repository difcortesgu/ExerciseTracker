import { at } from '@test/support/workout-engine';
import { aWorkoutSessionFixture, SESSION_STEPS } from '@test/support/workout-session-fixture';

import { toSeconds } from '@shared/domain/duration';

import { EMPTY_SET_LOG_VALUES } from '../../domain/set-log';

import type { WorkoutSession } from './workout-session';

const { pushupsSet1, pushupsSet2, rest, squats } = SESSION_STEPS;

const logOf = (session: WorkoutSession, stepIndex: number) =>
  session.snapshot().setLogs.find((entry) => entry.stepIndex === stepIndex)?.log;

/** A session whose first Pushups set just ended on a tick at 45 s (the rest runs). */
function afterFirstSet() {
  const fixture = aWorkoutSessionFixture();
  const session = fixture.start();
  fixture.tickAfter(45);
  return { fixture, session };
}

describe('WorkoutSession: set logs from completed steps (S3-10, S3-11)', () => {
  it('logs a timed set with its prefill and opens the log sheet over the rest', () => {
    const { session } = afterFirstSet();

    const { logSheet, setLogs, phase } = session.snapshot();

    expect(phase).toBe('rest');
    expect(setLogs).toHaveLength(1);
    expect(logSheet).toBe(setLogs[0]);
    expect(logSheet).toMatchObject({
      stepIndex: pushupsSet1,
      fields: ['reps', 'rpe'],
      log: { status: 'completed', values: EMPTY_SET_LOG_VALUES, completedAt: at(45) },
    });
    expect(logSheet?.log.duration && toSeconds(logSheet.log.duration)).toBe(40);
  });

  it('prefills a rep-based set from its target when Done is tapped', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(110);

    session.dispatch({ type: 'done' });

    expect(session.snapshot().logSheet?.log.values).toEqual({
      ...EMPTY_SET_LOG_VALUES,
      reps: 12,
    });
    expect(session.snapshot().logSheet?.fields).toEqual(['weight', 'reps', 'rpe']);
  });

  it('logs empty values when the prefill chain proposes values the domain rejects', () => {
    const fixture = aWorkoutSessionFixture({
      prefillChain: [{ name: 'BrokenPrefill', fill: (values) => ({ ...values, rpe: 42 }) }],
    });
    const session = fixture.start();

    fixture.tickAfter(45);

    expect(logOf(session, pushupsSet1)).toMatchObject({ values: EMPTY_SET_LOG_VALUES });
  });

  it('records a skipped work step as skipped, without a sheet', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(10);

    session.dispatch({ type: 'skip' });

    expect(logOf(session, pushupsSet1)?.status).toBe('skipped');
    expect(session.snapshot().logSheet).toBeNull();
  });

  it('fills the rest taken after a set when that rest ends', () => {
    const { fixture, session } = afterFirstSet();

    fixture.tickAfter(20);

    const log = logOf(session, pushupsSet1);
    expect(log?.status === 'completed' && log.restTaken && toSeconds(log.restTaken)).toBe(20);
  });

  it('closes the sheet when the next work step starts, keeping the logged values', () => {
    const { fixture, session } = afterFirstSet();

    fixture.tickAfter(20);

    expect(session.snapshot().logSheet).toBeNull();
    expect(logOf(session, pushupsSet1)?.status).toBe('completed');
  });

  it('keeps one log per step when a step is played again after Back', () => {
    const { fixture, session } = afterFirstSet();
    fixture.elapse(1);
    session.dispatch({ type: 'back' });

    fixture.tickAfter(40);

    expect(session.snapshot().setLogs.map((entry) => entry.stepIndex)).toEqual([pushupsSet1]);
    expect(logOf(session, pushupsSet1)?.completedAt).toBe(at(86));
  });
});

describe('WorkoutSession: logSet and closeLogSheet (S3-19, S3-20)', () => {
  it('stores valid values in place of the prefill and updates the open sheet', () => {
    const { session } = afterFirstSet();
    const values = { ...EMPTY_SET_LOG_VALUES, reps: 20, rpe: 8 };

    const result = session.logSet(pushupsSet1, values);

    expect(result).toEqual({ ok: true, value: session.snapshot() });
    expect(logOf(session, pushupsSet1)).toMatchObject({ status: 'completed', values });
    expect(session.snapshot().logSheet?.log.values).toEqual(values);
  });

  it('prefills the next set of the same exercise step from the saved values', () => {
    const { fixture, session } = afterFirstSet();
    session.logSet(pushupsSet1, { ...EMPTY_SET_LOG_VALUES, reps: 20, rpe: 8 });

    fixture.tickAfter(60);

    expect(logOf(session, pushupsSet2)).toMatchObject({
      values: { ...EMPTY_SET_LOG_VALUES, reps: 20 },
    });
  });

  it('edits one set among several and leaves the others as they are', () => {
    const { fixture, session } = afterFirstSet();
    fixture.tickAfter(60);
    const secondSet = logOf(session, pushupsSet2);

    session.logSet(pushupsSet1, { ...EMPTY_SET_LOG_VALUES, reps: 15 });

    expect(logOf(session, pushupsSet2)).toBe(secondSet);
  });

  it('rejects invalid values with the domain error and keeps the previous log', () => {
    const { session } = afterFirstSet();
    const before = session.snapshot();

    const result = session.logSet(pushupsSet1, { ...EMPTY_SET_LOG_VALUES, rpe: 11 });

    expect(result.ok || result.error.code).toBe('workout.invalidSetLog');
    expect(session.snapshot()).toBe(before);
  });

  it.each([
    ['a rest', rest],
    ['a step not completed yet', squats],
    ['a step outside the timeline', 99],
  ])('answers workout.unknownSetLog for %s', (_case, stepIndex) => {
    const { session } = afterFirstSet();

    const result = session.logSet(stepIndex, EMPTY_SET_LOG_VALUES);

    expect(result.ok || result.error.code).toBe('workout.unknownSetLog');
  });

  it('answers workout.unknownSetLog for a skipped set', () => {
    const fixture = aWorkoutSessionFixture();
    const session = fixture.start();
    fixture.tickAfter(10);
    session.dispatch({ type: 'skip' });

    const result = session.logSet(pushupsSet1, { ...EMPTY_SET_LOG_VALUES, reps: 3 });

    expect(result.ok || result.error.code).toBe('workout.unknownSetLog');
  });

  it('closes the sheet; the set keeps its values and listeners hear about it', () => {
    const { session } = afterFirstSet();
    const listener = jest.fn();
    session.subscribe(listener);

    session.closeLogSheet();

    expect(session.snapshot().logSheet).toBeNull();
    expect(logOf(session, pushupsSet1)?.status).toBe('completed');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('still edits logs on the summary and keeps the record in step', () => {
    const { session } = afterFirstSet();
    session.dispatch({ type: 'end' });

    session.logSet(pushupsSet1, { ...EMPTY_SET_LOG_VALUES, reps: 18 });

    const [logged] = session.snapshot().record?.setLogs ?? [];
    expect(logged?.status === 'completed' && logged.values.reps).toBe(18);
  });
});
