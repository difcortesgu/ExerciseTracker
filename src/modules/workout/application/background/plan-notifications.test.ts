import {
  aDemoTimeline,
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimeline,
  aTimelineExercise,
} from '@test/builders/timeline.builder';
import { anEngine, at, started } from '@test/support/workout-engine';

import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from '../../domain/step-kind';
import { NOTIFICATION_WINDOW } from '../../domain/workout-constants';

import { NOTIFICATION_TEXTS, notificationOf } from './notification-texts';
import { planNotifications } from './plan-notifications';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
const engine = anEngine();
const squats = aTimelineExercise('squats', 'Squats', ['reps']);

describe('planNotifications (S4-11, Q8)', () => {
  it('turns each upcoming phase change into a notification at its instant', () => {
    // 0 Get ready 5 s · 1 Pushups 40 s · 2 Rest 20 s · 3 Bodyweight Squat 12 reps
    const plan = planNotifications(started(engine, aDemoTimeline()), registry, at(1));

    expect(plan).toEqual([
      { at: at(5), title: 'Go: Pushups', body: '40 s' },
      { at: at(45), title: 'Rest · 20 s', body: 'Next: Bodyweight Squat' },
      {
        at: at(65),
        title: 'Go: Bodyweight Squat',
        body: '12 reps, then tap Done when finished',
      },
    ]);
  });

  it('says "Workout complete" at the end', () => {
    const timeline = aTimeline(aTimedWorkStep({ seconds: 10 }), aRestTimelineStep({ seconds: 60 }));

    expect(planNotifications(started(engine, timeline), registry, at(0))).toEqual([
      { at: at(5), title: 'Go: Pushups', body: '10 s' },
      { at: at(15), title: 'Rest · 60 s', body: NOTIFICATION_TEXTS.restIsLast },
      { at: at(75), ...NOTIFICATION_TEXTS.workoutComplete },
    ]);
  });

  it('is bounded by the window (Q8)', () => {
    const steps = Array.from({ length: NOTIFICATION_WINDOW + 5 }, () =>
      aTimedWorkStep({ seconds: 1 }),
    );

    expect(planNotifications(started(engine, aTimeline(...steps)), registry, at(0))).toHaveLength(
      NOTIFICATION_WINDOW,
    );
  });

  it('is empty while paused', () => {
    expect(
      planNotifications(started(engine, aDemoTimeline(), [['pause', 1]]), registry, at(2)),
    ).toEqual([]);
  });
});

describe('notification texts (S4-11)', () => {
  it('says "until done" for a rep-based step without a target', () => {
    const step = aRepsWorkStep({ exercise: squats, reps: null });

    expect(notificationOf(step, null)).toEqual({
      title: 'Go: Squats',
      body: 'Until done, then tap Done when finished',
    });
  });

  it('has a text for the lead-in countdown too', () => {
    const timeline = aDemoTimeline();
    const [countdown, pushups] = timeline.steps;
    if (countdown === undefined || pushups === undefined || !('rounds' in pushups)) {
      throw new Error('The demo starts with a countdown and Pushups.');
    }

    expect(notificationOf(countdown, pushups)).toEqual({
      title: 'Get ready',
      body: 'First: Pushups',
    });
  });

  it('names a rest followed by another rest, and a countdown with nothing after it', () => {
    const [countdown] = aTimeline().steps;
    if (countdown === undefined) throw new Error('Every timeline starts with a countdown.');

    expect(notificationOf(aRestTimelineStep({ seconds: 30 }), aRestTimelineStep())).toEqual({
      title: 'Rest · 30 s',
      body: 'Next: Rest',
    });
    expect(notificationOf(countdown, null)).toEqual({ title: 'Get ready', body: '' });
  });

  it('rounds seconds and says "1 rep"', () => {
    expect(notificationOf(aRepsWorkStep({ exercise: squats, reps: 1 }), null).body).toBe(
      '1 rep, then tap Done when finished',
    );
  });
});
