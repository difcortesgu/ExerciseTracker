import { domainError } from '@shared/domain/domain-error';
import { describeWorkoutSessionContract } from '@test/contracts/workout/workout-session.contract';
import { aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';
import { EMPTY_SET_LOG_VALUES } from '@modules/workout/domain/set-log';

import { FakeWorkoutSession } from './fake-workout-session';

const running = aWorkoutSnapshot().build();
const paused = aWorkoutSnapshot().inPhase('paused').allowing('resume', 'end').build();

describeWorkoutSessionContract('FakeWorkoutSession', () => {
  const session = new FakeWorkoutSession(running, paused);
  return { session, change: () => session.showNext() };
});

describe('FakeWorkoutSession', () => {
  it('shows the scripted snapshots in order and notifies listeners', () => {
    const session = new FakeWorkoutSession(running, paused);
    const listener = jest.fn();
    session.subscribe(listener);

    session.showNext();

    expect(session.snapshot()).toBe(paused);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('counts save retries', () => {
    const session = new FakeWorkoutSession(running);

    session.retrySave();
    session.retrySave();

    expect(session.saveRetries).toBe(2);
  });

  it('refuses to show more than it was scripted with (a test mistake)', () => {
    expect(() => new FakeWorkoutSession(running).showNext()).toThrow(/no next snapshot/);
  });

  it('shows any snapshot on demand', () => {
    const session = new FakeWorkoutSession(running);

    session.show(paused);

    expect(session.snapshot()).toBe(paused);
  });

  it('records dispatched commands and answers the current snapshot', () => {
    const session = new FakeWorkoutSession(running);

    expect(session.dispatch({ type: 'skip' })).toEqual({ ok: true, value: running });
    expect(session.dispatched).toEqual([{ type: 'skip' }]);
  });

  it('answers an arranged snapshot for a command and shows it', () => {
    const session = new FakeWorkoutSession(running).respondTo('pause', paused);
    const listener = jest.fn();
    session.subscribe(listener);

    expect(session.dispatch({ type: 'pause' })).toEqual({ ok: true, value: paused });
    expect(session.snapshot()).toBe(paused);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('answers an arranged rejection for a command and keeps the snapshot', () => {
    const rejection = domainError('workout.commandNotAllowed', 'Not now.', {
      command: 'done',
      phase: 'work',
    });
    const session = new FakeWorkoutSession(running).respondTo('done', rejection);

    expect(session.dispatch({ type: 'done' })).toEqual({ ok: false, error: rejection });
    expect(session.snapshot()).toBe(running);
  });

  it('records logged sets and answers the arranged outcome', () => {
    const invalid = Object.freeze({
      ...domainError('workout.invalidSetLog', 'Invalid.'),
      issues: [{ field: 'reps' as const, reason: 'outOfRange' as const }],
    });
    const session = new FakeWorkoutSession(running);
    const values = { ...EMPTY_SET_LOG_VALUES, reps: 12 };

    expect(session.logSet(3, values)).toEqual({ ok: true, value: running });
    session.respondToLogSet(invalid);
    expect(session.logSet(3, values)).toEqual({ ok: false, error: invalid });
    session.respondToLogSet(paused);
    expect(session.logSet(7, values)).toEqual({ ok: true, value: paused });
    expect(session.loggedSets).toEqual([
      { stepIndex: 3, values },
      { stepIndex: 3, values },
      { stepIndex: 7, values },
    ]);
  });

  it('counts closed log sheets and disposals', () => {
    const session = new FakeWorkoutSession(running);

    session.closeLogSheet();
    session.dispose();
    session.dispose();

    expect(session.closedLogSheets).toBe(1);
    expect(session.disposeCount).toBe(2);
    expect(session.isDisposed).toBe(true);
  });
});
