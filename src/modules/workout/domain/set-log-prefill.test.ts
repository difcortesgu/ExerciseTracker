import { aCompletedSetLog, anAdHocSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';
import {
  aRepsWorkStep,
  aRound,
  aTimedWorkStep,
  aTimelineExercise,
} from '@test/builders/timeline.builder';
import { unwrap } from '@test/support/unwrap';

import { createWeight } from '@shared/domain/weight';

import { EMPTY_LAST_SESSION, type LastSessionLogs } from './last-session-logs';
import { adHocWorkStep } from './set-log-prefill';
import { EMPTY_SET_LOG_VALUES, loggedFieldsOf, type SetLog } from './set-log';
import {
  DEFAULT_PREFILL_CHAIN,
  LastSessionPrefill,
  PreviousSetPrefill,
  prefillSetLog,
  TargetPrefill,
  type PrefillContext,
  type PrefillStrategy,
} from './set-log-prefill';
import type { WorkStep } from './timeline';

const contextFor = (
  step: WorkStep,
  earlierLogs: readonly SetLog[] = [],
  lastSession: LastSessionLogs = EMPTY_LAST_SESSION,
): PrefillContext => ({
  step,
  fields: loggedFieldsOf(step.exercise.trackedMetrics),
  earlierLogs,
  lastSession,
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

describe('LastSessionPrefill (S4-10, Q7)', () => {
  const step = aRepsWorkStep({
    exercise: squatsTracking,
    exerciseStepId: 'squats-step',
    set: { number: 2, of: 3 },
    rounds: [aRound('circuit', 2, 3)],
  });
  const logOf = (
    options: { exerciseStepId?: string; setNumber?: number; round?: number; reps?: number } = {},
  ) =>
    aCompletedSetLog({
      step: aRepsWorkStep({
        exercise: squatsTracking,
        exerciseStepId: options.exerciseStepId ?? 'squats-step',
        set: { number: options.setNumber ?? 2, of: 3 },
        rounds: [aRound('circuit', options.round ?? 2, 3)],
      }),
      values: { reps: options.reps ?? 9, weight: fifty, rpe: 8 },
    });
  const fill = (lastSession: LastSessionLogs, values = EMPTY_SET_LOG_VALUES) =>
    LastSessionPrefill.fill(values, contextFor(step, [], lastSession));

  it('fills empty fields from the same step of the last session of the routine, never RPE', () => {
    const lastSession = {
      sameRoutine: [logOf({ round: 1, reps: 5 }), logOf({ reps: 9 })],
      sameExercise: [],
    };

    expect(fill(lastSession)).toEqual({ ...EMPTY_SET_LOG_VALUES, reps: 9, weight: fifty });
  });

  it('keeps fields an earlier link already filled', () => {
    const lastSession = { sameRoutine: [logOf()], sameExercise: [] };

    expect(fill(lastSession, { ...EMPTY_SET_LOG_VALUES, reps: 12 })).toMatchObject({
      reps: 12,
      weight: fifty,
    });
  });

  it('falls back to the same exercise and set number of any session', () => {
    const lastSession = {
      sameRoutine: [logOf({ exerciseStepId: 'other-step' })],
      sameExercise: [
        logOf({ exerciseStepId: 'elsewhere', round: 1, setNumber: 3, reps: 4 }),
        logOf({ exerciseStepId: 'elsewhere', round: 1, reps: 7 }),
      ],
    };

    expect(fill(lastSession)).toMatchObject({ reps: 7 });
  });

  it('takes nothing from a skipped log', () => {
    const skipped = aSkippedSetLog({ step });
    const lastSession = { sameRoutine: [skipped], sameExercise: [skipped] };

    expect(fill(lastSession)).toEqual(EMPTY_SET_LOG_VALUES);
  });

  it('changes nothing without a last session (Sprint 3 behaviour)', () => {
    const chain = [...DEFAULT_PREFILL_CHAIN, LastSessionPrefill];
    const context = contextFor(aRepsWorkStep({ target: { reps: 12 } }));

    expect(prefillSetLog(chain, context)).toEqual(prefillSetLog(DEFAULT_PREFILL_CHAIN, context));
  });

  it('comes after the target and previous-set links in the chain (Q7)', () => {
    const lastSession = { sameRoutine: [logOf({ reps: 9 })], sameExercise: [] };
    const targeted = { ...step, target: { reps: 12 } };
    const chain = [...DEFAULT_PREFILL_CHAIN, LastSessionPrefill];

    expect(prefillSetLog(chain, contextFor(targeted, [], lastSession))).toMatchObject({
      reps: 12,
      weight: fifty,
    });
  });
});

describe('prefill of a quick-workout set (S4-15)', () => {
  const step = adHocWorkStep(squatsTracking, 2);

  it('describes the next ad-hoc set as a rep-based step without target', () => {
    expect(step).toMatchObject({
      kind: 'work-reps',
      reps: null,
      exercise: squatsTracking,
      set: { number: 2, of: 2 },
      target: {},
    });
  });

  it('takes the previous set of the same exercise in this quick workout', () => {
    const earlier = [
      anAdHocSetLog({ exercise: squatsTracking, values: { reps: 8, weight: forty } }),
      anAdHocSetLog({
        stepIndex: 1,
        exercise: aTimelineExercise('row', 'Row'),
        values: { reps: 3 },
      }),
    ];

    expect(PreviousSetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(step, earlier))).toEqual({
      ...EMPTY_SET_LOG_VALUES,
      reps: 8,
      weight: forty,
    });
  });

  it('never matches an ad-hoc log to a planned step, nor a planned log to an ad-hoc step', () => {
    const planned = aRepsWorkStep({ exercise: squatsTracking });
    const adHoc = anAdHocSetLog({ exercise: squatsTracking, values: { reps: 8 } });
    const plannedLog = aCompletedSetLog({ step: planned, values: { reps: 5 } });

    expect(PreviousSetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(planned, [adHoc]))).toEqual(
      EMPTY_SET_LOG_VALUES,
    );
    expect(PreviousSetPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(step, [plannedLog]))).toEqual(
      EMPTY_SET_LOG_VALUES,
    );
  });

  it('falls back to the same exercise and set number of the last session; ad-hoc logs never match a routine step', () => {
    const last = anAdHocSetLog({ exercise: squatsTracking, setNumber: 2, values: { reps: 6 } });
    const lastSession = { sameRoutine: [last], sameExercise: [last] };

    expect(
      LastSessionPrefill.fill(EMPTY_SET_LOG_VALUES, contextFor(step, [], lastSession)),
    ).toMatchObject({
      reps: 6,
    });
  });
});
