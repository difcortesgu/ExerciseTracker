import { flushPromises } from '@test/support/flush-promises';
import { at } from '@test/support/workout-engine';
import { aWorkoutSessionFixture } from '@test/support/workout-session-fixture';
import { aTimedWorkStep, aTimeline } from '@test/builders/timeline.builder';

import { NOTIFICATION_WINDOW } from '../../domain/workout-constants';

/** Lock-screen cues effectively on (stored on and granted). */
const cuesOn = () => aWorkoutSessionFixture({ backgroundCues: 'on', lockScreenCues: true });

describe('lock-screen cues in the background (S4-13, ADR-007 §6)', () => {
  it('schedules the upcoming phase changes when the app goes to the background', async () => {
    const fixture = cuesOn();
    fixture.start();
    fixture.elapse(2);

    fixture.lifecycle.moveTo('background');
    await flushPromises();

    expect(fixture.scheduler.calls).toEqual(['cancelAll', 'schedule']);
    expect(fixture.scheduler.pending.map(({ at: when, title }) => [when, title])).toEqual([
      [at(5), 'Go: Pushups'],
      [at(45), 'Rest · 20 s'],
      [at(65), 'Go: Pushups'],
      [at(105), 'Go: Squats'],
    ]);
  });

  it('schedules nothing when lock-screen cues are off, and says so on the snapshot', async () => {
    const fixture = aWorkoutSessionFixture({ backgroundCues: 'off' });
    const session = fixture.start();

    fixture.lifecycle.moveTo('background');
    await flushPromises();

    expect(fixture.scheduler.calls).toEqual([]);
    expect(session.snapshot().backgroundCues).toBe('off');
  });

  it('schedules nothing while paused', async () => {
    const fixture = cuesOn();
    const session = fixture.start();
    session.dispatch({ type: 'pause' });

    fixture.lifecycle.moveTo('background');
    await flushPromises();

    expect(fixture.scheduler.pending).toEqual([]);
  });

  it('cancels everything on return, catches up silently and re-reads the setting', async () => {
    const fixture = cuesOn();
    const session = fixture.start();
    fixture.lifecycle.moveTo('background');
    await flushPromises();
    fixture.lockScreenCues.on = false;
    fixture.elapse(50);

    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(fixture.scheduler.pending).toEqual([]);
    expect(fixture.scheduler.calls.at(-1)).toBe('cancelAll');
    expect(session.snapshot()).toMatchObject({ phase: 'rest', backgroundCues: 'off' });
  });

  it('notes that the cues ran out when the plan window ended before the return (Q8)', async () => {
    const steps = Array.from({ length: NOTIFICATION_WINDOW + 5 }, () =>
      aTimedWorkStep({ seconds: 2 }),
    );
    const fixture = aWorkoutSessionFixture({
      timeline: aTimeline(...steps),
      backgroundCues: 'on',
      lockScreenCues: true,
    });
    const session = fixture.start();
    fixture.lifecycle.moveTo('background');
    await flushPromises();
    fixture.elapse(5 + 2 * NOTIFICATION_WINDOW + 1);

    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(session.snapshot().notices).toContain('lockScreenCuesRanOut');
  });

  it('adds no notice when the return came within the window', async () => {
    const fixture = cuesOn();
    const session = fixture.start();
    fixture.lifecycle.moveTo('background');
    await flushPromises();
    fixture.elapse(10);

    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(session.snapshot().notices).toEqual([]);
  });

  it('cancels pending notifications when the session is disposed', async () => {
    const fixture = cuesOn();
    const session = fixture.start();
    fixture.lifecycle.moveTo('background');
    await flushPromises();

    session.dispose();
    await flushPromises();

    expect(fixture.scheduler.pending).toEqual([]);
  });

  it('logs a scheduling failure and keeps the workout running', async () => {
    const fixture = cuesOn();
    const session = fixture.start();
    fixture.scheduler.failNext('schedule');

    fixture.lifecycle.moveTo('background');
    await flushPromises();

    expect(fixture.logger.entriesAt('warn')).toEqual([
      expect.objectContaining({ message: 'The lock-screen cues could not be scheduled.' }),
    ]);
    expect(session.snapshot().phase).toBe('countdown');
  });

  it('reads a failing setting as off on return', async () => {
    const fixture = cuesOn();
    const session = fixture.start();
    fixture.lockScreenCues.fail = true;

    fixture.lifecycle.moveTo('background');
    fixture.lifecycle.moveTo('active');
    await flushPromises();

    expect(session.snapshot().backgroundCues).toBe('off');
  });
});
