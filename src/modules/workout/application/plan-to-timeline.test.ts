import * as fc from 'fast-check';

import { toSeconds } from '@shared/domain/duration';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { aValidRoutine } from '@test/builders/routine.arbitrary';
import { aWorkoutPlan, DEMO_EXERCISE_REFERENCES } from '@test/builders/workout-plan.builder';

import type { TimelineStep } from '../domain/timeline';

import { planToTimeline } from './plan-to-timeline';

const describeStep = (step: TimelineStep): string => {
  const length = step.duration === null ? null : `${toSeconds(step.duration)} s`;
  if ('exercise' in step) {
    return `${step.exercise.name} ${step.kind === 'work-reps' ? `${String(step.reps)} reps` : length}`;
  }
  return step.kind === 'rest' ? `Rest ${length} ${step.restOrigin}` : `Get ready ${length}`;
};

describe('planToTimeline (S3-05)', () => {
  it('maps the demo routine into 12 steps behind "Get ready 5 s"', () => {
    const timeline = planToTimeline(aWorkoutPlan().build());

    expect(timeline.steps.map(describeStep)).toEqual([
      'Get ready 5 s',
      'Pushups 40 s',
      'Rest 20 s standalone',
      'Bodyweight Squat 12 reps',
      'Rest 90 s betweenRounds',
      'Pushups 40 s',
      'Rest 20 s standalone',
      'Bodyweight Squat 12 reps',
      'Rest 90 s betweenRounds',
      'Pushups 40 s',
      'Rest 20 s standalone',
      'Bodyweight Squat 12 reps',
    ]);
  });

  it('carries the origin, set, target and exercise reference of a work step unchanged', () => {
    const plan = aWorkoutPlan().build();
    const planned = plan.steps[3];

    const mapped = planToTimeline(plan).steps[4];

    expect(planned?.kind).toBe('rest');
    expect(mapped).toEqual({ ...planned });
    const squats = plan.steps[2];
    expect(planToTimeline(plan).steps[3]).toEqual({
      kind: 'work-reps',
      duration: null,
      reps: 12,
      path: squats?.path,
      rounds: squats?.rounds,
      exerciseStepId: 'squats-step',
      set: { number: 1, of: 1 },
      target: { reps: 12 },
      exercise: {
        id: DEMO_EXERCISE_REFERENCES.squats.id,
        name: 'Bodyweight Squat',
        trackedMetrics: ['reps', 'weight'],
      },
    });
  });

  it('maps a timed work step with its duration and target', () => {
    const plan = aWorkoutPlan().build();

    expect(planToTimeline(plan).steps[1]).toMatchObject({
      kind: 'work-timed',
      duration: plan.steps[0]?.kind === 'work-timed' ? plan.steps[0].duration : null,
      exerciseStepId: 'pushups-step',
      exercise: { name: 'Pushups', trackedMetrics: ['reps'] },
    });
  });

  it('refuses a plan whose work step refers to an unresolved exercise (programmer error)', () => {
    const plan = aWorkoutPlan().withExercises(DEMO_EXERCISE_REFERENCES.pushups).build();

    expect(() => planToTimeline(plan)).toThrow(/bodyweight-squat/);
  });

  it('keeps one step per planned step in order, plus the lead-in, for any routine', () => {
    fc.assert(
      fc.property(aValidRoutine(), (routine) => {
        const plan = aWorkoutPlan().forRoutine(routine).withGeneratedExercises().build();

        const timeline = planToTimeline(plan);

        expect(timeline.steps).toHaveLength(plan.steps.length + 1);
        expect(timeline.steps.slice(1).map((step) => step.kind)).toEqual(
          plan.steps.map((step) => step.kind),
        );
      }),
      { numRuns: 50 },
    );
  });

  it('builds a frozen timeline', () => {
    expect(Object.isFrozen(planToTimeline(aWorkoutPlan().forRoutine(aDemoRoutine()).build()))).toBe(
      true,
    );
  });
});
