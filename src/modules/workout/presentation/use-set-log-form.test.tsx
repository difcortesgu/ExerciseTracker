import { act, renderHook } from '@testing-library/react-native';

import { createDistance, distanceIn } from '@shared/domain/distance';
import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { createWeight, weightIn } from '@shared/domain/weight';
import { aCompletedSetLog, aCompletedSetLogEntry } from '@test/builders/set-log.builder';
import { aRepsWorkStep, aTimelineExercise } from '@test/builders/timeline.builder';
import { aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';
import { unwrap } from '@test/support/unwrap';

import type { LogSetError } from '../application/workout-errors';
import type { InvalidSetLogError, SetLogValues } from '../domain/set-log';

import { useSetLogForm } from './use-set-log-form';

const METRIC = { weight: 'kg', distance: 'metric' } as const;
const IMPERIAL = { weight: 'lb', distance: 'imperial' } as const;

const step = aRepsWorkStep({
  exercise: aTimelineExercise('run', 'Squats', ['reps', 'weight', 'distance']),
});
const entry = aCompletedSetLogEntry(
  step,
  aCompletedSetLog({
    step,
    stepIndex: 5,
    values: {
      reps: 12,
      weight: unwrap(createWeight(60, 'kg')),
      distance: unwrap(createDistance(400, 'm')),
    },
  }),
);

const invalid = (...issues: InvalidSetLogError['issues']): LogSetError => ({
  ...domainError('workout.invalidSetLog', 'bad'),
  issues,
});

async function renderForm(
  options: {
    readonly units?: typeof METRIC | typeof IMPERIAL;
    readonly onSave?: jest.Mock;
    readonly onSaved?: jest.Mock;
  } = {},
) {
  const onSave = options.onSave ?? jest.fn(() => ok(aWorkoutSnapshot().build()));
  const onSaved = options.onSaved ?? jest.fn();
  const hook = await renderHook(() =>
    useSetLogForm({ entry, units: options.units ?? METRIC, onSave, onSaved }),
  );
  return { ...hook, onSave, onSaved };
}

describe('useSetLogForm — values of one set (S3-19, S3-20)', () => {
  it('starts from the logged values in the preferred units, for the tracked fields only', async () => {
    const { result } = await renderForm({ units: IMPERIAL });

    expect(result.current.view.fields).toEqual(['weight', 'reps', 'distance', 'rpe']);
    expect(result.current.view.values.reps).toBe(12);
    expect(result.current.view.weightUnit).toBe('lb');
    expect(result.current.view.values.weight).toBeCloseTo(132.277, 2);
    expect(result.current.view.distanceUnit).toBe('mi');
    expect(result.current.view.distanceUnits).toEqual(['mi']);
    expect(result.current.view.values.distance).toBeCloseTo(0.2485, 3);
    expect(result.current.view.values.rpe).toBeNull();
  });

  it('saves the edited values in canonical units through the session', async () => {
    const { result, onSave, onSaved } = await renderForm({ units: IMPERIAL });

    await act(async () => {
      result.current.view.onRepsChange(10);
      result.current.view.onWeightChange(100);
      result.current.view.onDistanceChange(1, 'mi');
      result.current.view.onRpeChange(8.5);
    });
    await act(async () => result.current.save());

    expect(onSave).toHaveBeenCalledTimes(1);
    const [stepIndex, values] = onSave.mock.calls[0] as [number, SetLogValues];
    expect(stepIndex).toBe(5);
    expect(values.reps).toBe(10);
    expect(values.rpe).toBe(8.5);
    expect(weightIn(unwrap(valueOf(values.weight)), 'lb')).toBeCloseTo(100, 6);
    expect(distanceIn(unwrap(valueOf(values.distance)), 'mi')).toBeCloseTo(1, 6);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('clears a field that was emptied', async () => {
    const { result, onSave } = await renderForm();

    await act(async () => result.current.view.onWeightChange(null));
    await act(async () => result.current.save());

    expect(onSave.mock.calls[0]?.[1]).toMatchObject({ weight: null, reps: 12 });
  });

  it('shows the domain issues next to their fields and does not report a save', async () => {
    const onSave = jest.fn(() =>
      err(invalid({ field: 'reps', reason: 'outOfRange' }, { field: 'rpe', reason: 'notOnScale' })),
    );
    const { result, onSaved } = await renderForm({ onSave });

    await act(async () => result.current.save());

    expect(result.current.view.errors.reps).toMatch(/between 0 and 999/);
    expect(result.current.view.errors.rpe).toMatch(/half/);
    expect(result.current.view.errors.weight).toBeUndefined();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('clears an issue once the field is edited', async () => {
    const onSave = jest.fn(() => err(invalid({ field: 'reps', reason: 'notWholeNumber' })));
    const { result } = await renderForm({ onSave });
    await act(async () => result.current.save());

    await act(async () => result.current.view.onRepsChange(5));

    expect(result.current.view.errors.reps).toBeUndefined();
  });

  it('explains in words an issue about a value the exercise does not track', async () => {
    const onSave = jest.fn(() => err(invalid({ field: 'weight', reason: 'notLogged' })));
    const { result } = await renderForm({ onSave });

    await act(async () => result.current.save());

    expect(result.current.view.errors.weight).toBe('This exercise does not track this value.');
  });

  it('refuses a negative weight or distance before saving, naming the fields', async () => {
    const { result, onSave, onSaved } = await renderForm();

    await act(async () => {
      result.current.view.onWeightChange(-5);
      result.current.view.onDistanceChange(-1, 'm');
    });
    await act(async () => result.current.save());

    expect(result.current.view.errors.weight).toBe('Enter a number of 0 or more.');
    expect(result.current.view.errors.distance).toBe('Enter a number of 0 or more.');
    expect(onSave).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows a general failure for an unknown set', async () => {
    const onSave = jest.fn(() => err(domainError('workout.unknownSetLog', 'no log')));
    const { result, onSaved } = await renderForm({ onSave });

    await act(async () => result.current.save());

    expect(result.current.failure).toBe('This set could not be saved.');
    expect(onSaved).not.toHaveBeenCalled();
  });
});

function valueOf<T>(value: T | null) {
  return value === null ? err(new Error('A value was expected.')) : ok(value);
}
