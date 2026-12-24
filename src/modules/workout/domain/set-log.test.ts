import { createDistance } from '@shared/domain/distance';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { createWeight } from '@shared/domain/weight';
import { seconds } from '@test/builders/builder-support';
import {
  aRepsWorkStep,
  aRound,
  aTimedWorkStep,
  aTimelineExercise,
} from '@test/builders/timeline.builder';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import {
  adHocSetLog,
  completedSetLog,
  EMPTY_SET_LOG_VALUES,
  loggedFieldsOf,
  skippedSetLog,
  validateSetLogValues,
  type SetLogValues,
} from './set-log';
import { MAX_LOGGED_REPS } from './workout-constants';

const COMPLETED_AT = unwrap(instantFromEpochMilliseconds(1_000_000));
const KG_60 = unwrap(createWeight(60, 'kg'));
const M_400 = unwrap(createDistance(400, 'm'));
const ALL_FIELDS = loggedFieldsOf(['weight', 'reps', 'distance']);

const values = (changes: Partial<SetLogValues>): SetLogValues => ({
  ...EMPTY_SET_LOG_VALUES,
  ...changes,
});

describe('loggedFieldsOf (S3-10)', () => {
  it('logs reps, weight and distance among the tracked metrics, in canonical order, plus RPE', () => {
    expect(loggedFieldsOf(['distance', 'reps', 'weight'])).toEqual([
      'weight',
      'reps',
      'distance',
      'rpe',
    ]);
  });

  it('never makes time a field (it comes from the timer) and offers RPE on every set', () => {
    expect(loggedFieldsOf(['time'])).toEqual(['rpe']);
  });

  it('lists RPE once when it is tracked too', () => {
    expect(loggedFieldsOf(['reps', 'rpe'])).toEqual(['reps', 'rpe']);
  });
});

describe('validateSetLogValues (S3-10, Q10)', () => {
  it('accepts empty values', () => {
    expect(validateSetLogValues(EMPTY_SET_LOG_VALUES, ALL_FIELDS)).toEqual({
      ok: true,
      value: EMPTY_SET_LOG_VALUES,
    });
  });

  it('accepts whole reps from 0 to MAX_LOGGED_REPS, weight, distance and RPE in 0.5 steps', () => {
    const valid = values({ reps: MAX_LOGGED_REPS, weight: KG_60, distance: M_400, rpe: 7.5 });

    expect(unwrap(validateSetLogValues(valid, ALL_FIELDS))).toEqual(valid);
    expect(validateSetLogValues(values({ reps: 0, rpe: 1 }), ALL_FIELDS).ok).toBe(true);
    expect(validateSetLogValues(values({ rpe: 10 }), ALL_FIELDS).ok).toBe(true);
  });

  it('returns frozen values', () => {
    expect(Object.isFrozen(unwrap(validateSetLogValues(values({ reps: 3 }), ALL_FIELDS)))).toBe(
      true,
    );
  });

  it.each([
    [values({ reps: 2.5 }), 'reps', 'notWholeNumber'],
    [values({ reps: Number.NaN }), 'reps', 'notWholeNumber'],
    [values({ reps: -1 }), 'reps', 'outOfRange'],
    [values({ reps: MAX_LOGGED_REPS + 1 }), 'reps', 'outOfRange'],
    [values({ rpe: 0.5 }), 'rpe', 'outOfRange'],
    [values({ rpe: 10.5 }), 'rpe', 'outOfRange'],
    [values({ rpe: Number.POSITIVE_INFINITY }), 'rpe', 'outOfRange'],
    [values({ rpe: 7.25 }), 'rpe', 'notOnScale'],
  ] as const)('rejects %o: %s %s', (invalid, field, reason) => {
    const error = unwrapErr(validateSetLogValues(invalid, ALL_FIELDS));

    expect(error.code).toBe('workout.invalidSetLog');
    expect(error.issues).toEqual([{ field, reason }]);
  });

  it('rejects a value for a field the exercise does not log', () => {
    const error = unwrapErr(validateSetLogValues(values({ weight: KG_60 }), ['reps', 'rpe']));

    expect(error.issues).toEqual([{ field: 'weight', reason: 'notLogged' }]);
  });

  it('lists every invalid field', () => {
    const invalid = values({ reps: -3, distance: M_400, rpe: 11 });

    expect(unwrapErr(validateSetLogValues(invalid, ['reps', 'rpe'])).issues).toEqual([
      { field: 'reps', reason: 'outOfRange' },
      { field: 'distance', reason: 'notLogged' },
      { field: 'rpe', reason: 'outOfRange' },
    ]);
  });
});

describe('completedSetLog (S3-10)', () => {
  const step = aTimedWorkStep({
    exercise: aTimelineExercise('pushups', 'Pushups', ['reps']),
    exerciseStepId: 'pushups-step',
    path: [0, 0, 0],
    rounds: [aRound('circuit', 2, 3)],
    set: { number: 1, of: 2 },
  });

  it('holds the exercise, origin, values, measured duration, rest taken and completion instant', () => {
    const log = unwrap(
      completedSetLog({
        stepIndex: 5,
        step,
        values: values({ reps: 20, rpe: 8 }),
        duration: seconds(38),
        restTaken: seconds(20),
        completedAt: COMPLETED_AT,
      }),
    );

    expect(log).toEqual({
      status: 'completed',
      exerciseId: step.exercise.id,
      origin: {
        kind: 'planned',
        stepIndex: 5,
        exerciseStepId: 'pushups-step',
        blockPath: [0, 0, 0],
        rounds: [aRound('circuit', 2, 3)],
        setNumber: 1,
      },
      values: { reps: 20, weight: null, distance: null, rpe: 8 },
      duration: seconds(38),
      restTaken: seconds(20),
      completedAt: COMPLETED_AT,
    });
    expect(Object.isFrozen(log)).toBe(true);
    expect(Object.isFrozen(log.origin)).toBe(true);
  });

  it('validates the values against the fields of the exercise', () => {
    const result = completedSetLog({
      stepIndex: 1,
      step,
      values: values({ weight: KG_60 }),
      duration: seconds(40),
      restTaken: null,
      completedAt: COMPLETED_AT,
    });

    expect(unwrapErr(result).issues).toEqual([{ field: 'weight', reason: 'notLogged' }]);
  });
});

describe('skippedSetLog (S3-10, Q6)', () => {
  it('records the skipped step without values', () => {
    const step = aRepsWorkStep({ exerciseStepId: 'squats-step' });

    const log = skippedSetLog({ stepIndex: 3, step, completedAt: COMPLETED_AT });

    expect(log).toEqual({
      status: 'skipped',
      exerciseId: step.exercise.id,
      origin: expect.objectContaining({ stepIndex: 3, exerciseStepId: 'squats-step' }),
      completedAt: COMPLETED_AT,
    });
    expect(Object.isFrozen(log)).toBe(true);
  });
});

describe('adHocSetLog (S4-15, Q2)', () => {
  const row = aTimelineExercise('row', 'Row', ['weight', 'reps']);

  it('logs a quick-workout set by logging order and set number, without timer times', () => {
    const log = unwrap(
      adHocSetLog({
        stepIndex: 4,
        setNumber: 2,
        exercise: row,
        values: values({ reps: 10, weight: KG_60 }),
        completedAt: COMPLETED_AT,
      }),
    );

    expect(log).toEqual({
      status: 'completed',
      exerciseId: row.id,
      origin: { kind: 'adHoc', stepIndex: 4, setNumber: 2 },
      values: { reps: 10, weight: KG_60, distance: null, rpe: null },
      duration: null,
      restTaken: null,
      completedAt: COMPLETED_AT,
    });
    expect(Object.isFrozen(log.origin)).toBe(true);
  });

  it('validates the values for the exercise (S3-10)', () => {
    const result = adHocSetLog({
      stepIndex: 0,
      setNumber: 1,
      exercise: row,
      values: values({ distance: M_400 }),
      completedAt: COMPLETED_AT,
    });

    expect(unwrapErr(result).issues).toEqual([{ field: 'distance', reason: 'notLogged' }]);
  });
});
