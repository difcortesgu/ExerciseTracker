import { aCompletedSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';
import { aRepsWorkStep, aTimedWorkStep, aTimelineExercise } from '@test/builders/timeline.builder';
import { unwrap } from '@test/support/unwrap';

import { createWeight } from '@shared/domain/weight';

import { EMPTY_SET_LOG_VALUES, loggedFieldsOf, type SetLog } from './set-log';
import {
  DEFAULT_PREFILL_CHAIN,
  PreviousSetPrefill,
  prefillSetLog,
  TargetPrefill,
  type PrefillContext,
  type PrefillStrategy,
} from './set-log-prefill';
import type { WorkStep } from './timeline';

const contextFor = (step: WorkStep, earlierLogs: readonly SetLog[] = []): PrefillContext => ({
  step,
  fields: loggedFieldsOf(step.exercise.trackedMetrics),
  earlierLogs,
});

const squatsTracking = aTimelineExercise('bodyweight-squat', 'Bodyweight Squat', [
  'reps',
  'weight',
]);
const forty = unwrap(createWeight(40, 'kg'));
const fifty = unwrap(createWeight(50, 'kg'));

describe('TargetPrefill', () => {
  it('fills the set targets among the logged fields', () => {
    const step = aRepsWorkStep({ exercise: squatsTracking, target: { reps: 12, weight: forty } });

    expect(TargetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(step))).toEqual({
      ...EMPTY_SET_LOG_VALUES,
      reps: 12,
      weight: forty,
    });
  });

  it('leaves fields that are not logged or already filled', () => {
    const step = aRepsWorkStep({ target: { reps: 12, weight: forty } });
    const filled = { ...EMPTY_SET_LOG_VALUES, reps: 8 };

    expect(TargetPrefill.fill(filled, { ...contextFor(step), fields: ['reps', 'rpe'] })).toEqual(
      filled,
    );
  });

  it('has nothing to fill for "until done" or a timed step without a reps target', () => {
    expect(
      TargetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(aRepsWorkStep({ reps: null }))),
    ).toEqual(EMPTY_SET_LOG_VALUES);
    expect(TargetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(aTimedWorkStep()))).toEqual(
      EMPTY_SET_LOG_VALUES,
    );
  });
});

describe('PreviousSetPrefill', () => {
  const pushups = aTimedWorkStep({ exerciseStepId: 'pushups-step' });

  it('fills empty fields from the latest completed log of the same exercise step, never RPE', () => {
    const earlier = [
      aCompletedSetLog({ step: pushups, stepIndex: 1, values: { reps: 20, rpe: 7 } }),
      aCompletedSetLog({ step: pushups, stepIndex: 5, values: { reps: 18, rpe: 8 } }),
    ];

    expect(PreviousSetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(pushups, earlier))).toEqual({
      ...EMPTY_SET_LOG_VALUES,
      reps: 18,
    });
  });

  it('ignores skipped logs and logs of other exercise steps', () => {
    const other = aTimedWorkStep({ exerciseStepId: 'other-step' });
    const earlier = [
      aCompletedSetLog({ step: pushups, stepIndex: 1, values: { reps: 20 } }),
      aCompletedSetLog({ step: other, stepIndex: 3, values: { reps: 5 } }),
      aSkippedSetLog({ step: pushups, stepIndex: 5 }),
    ];

    expect(PreviousSetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(pushups, earlier)).reps).toBe(
      20,
    );
  });

  it('keeps the values when there is no earlier set', () => {
    expect(PreviousSetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(pushups))).toEqual(
      EMPTY_SET_LOG_VALUES,
    );
  });
});

describe('prefillSetLog (Chain of Responsibility)', () => {
  it('starts empty and lets every link fill what is still empty, target first (Q2)', () => {
    const step = aRepsWorkStep({ exercise: squatsTracking, exerciseStepId: 'squats-step' });
    const earlier = [
      aCompletedSetLog({ step, stepIndex: 3, values: { reps: 10, weight: fifty, rpe: 9 } }),
    ];

    expect(prefillSetLog(DEFAULT_PREFILL_CHAIN, contextFor(step, earlier))).toEqual({
      reps: 12,
      weight: fifty,
      distance: null,
      rpe: null,
    });
  });

  it('runs an appended strategy after the built-in links without changing them', () => {
    const appended: PrefillStrategy = {
      name: 'FixedReps',
      fill: (values) => ({ ...values, reps: values.reps ?? 99 }),
    };
    const step = aRepsWorkStep({ reps: null });

    expect(prefillSetLog([...DEFAULT_PREFILL_CHAIN, appended], contextFor(step)).reps).toBe(99);
  });

  it('names the default links in priority order', () => {
    expect(DEFAULT_PREFILL_CHAIN.map((link) => link.name)).toEqual([
      'TargetPrefill',
      'PreviousSetPrefill',
    ]);
  });
});
