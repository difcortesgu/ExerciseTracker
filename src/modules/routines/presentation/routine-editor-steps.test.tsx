import '@test/support/routine-animation-harness';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';

import { distanceIn } from '@shared/domain/distance';
import { toSeconds } from '@shared/domain/duration';
import { ok } from '@shared/domain/result';
import { weightIn } from '@shared/domain/weight';
import { aRoutineCheck } from '@test/builders/routine-dtos.builder';

import { aBlock, anExerciseStep, aRoutine, aSet } from '@test/builders/routine.builder';
import type { ExerciseStepBuilder } from '@test/builders/routine.builder';
import {
  BODYWEIGHT_SQUAT,
  PUSHUPS,
  libraryExercise,
  renderRoutineEditor,
  type LibraryExercise,
  type RoutineHarnessOptions,
} from '@test/support/routine-app-harness';

import type { SaveRoutine } from '../application/save-routine';
import type { ExerciseSet, Routine } from '../domain/routine';

const SLED = libraryExercise('sled', 'Sled push', ['distance', 'weight', 'time']);
const MY_CURL = {
  ...libraryExercise('my-curl', 'My curl', ['reps', 'weight']),
  item: { ...libraryExercise('my-curl', 'My curl', []).item, isCustom: true },
};
const OLD_PRESS: LibraryExercise = {
  ...libraryExercise('old-press', 'Old press', ['reps']),
  isArchived: true,
};
const LIBRARY = [PUSHUPS, BODYWEIGHT_SQUAT, SLED, MY_CURL, OLD_PRESS];

const routineWith = (step: ExerciseStepBuilder): Routine =>
  aRoutine()
    .withId('steps')
    .named('Steps')
    .with(aBlock().withId('circuit').label('Circuit').with(step))
    .build();

const open = (step: ExerciseStepBuilder, options: RoutineHarnessOptions = {}) =>
  renderRoutineEditor(routineWith(step.withId('step')), { library: LIBRARY, ...options });

/** Waits for the exercise's name (resolved by CheckRoutine) to show in the step row. */
const stepRow = async (name: string) => {
  const row = screen.getByTestId('node-row-step');
  await within(row).findByText(name);
  return row;
};

/** A number with more digits than a double can hold: parsed as Infinity, which the domain rejects. */
const TOO_LARGE = '9'.repeat(400);

/** Records what Save stores, so a test can read the edited set back as the domain holds it. */
function recordingSave() {
  const saveRoutine: jest.MockedFunction<SaveRoutine> = jest.fn((routine) =>
    Promise.resolve(ok({ routine, check: aRoutineCheck().build() })),
  );
  const savedSet = async (setIndex = 0): Promise<ExerciseSet | undefined> => {
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    const saved = saveRoutine.mock.lastCall?.[0];
    const circuit = saved?.root.children[0];
    const step = circuit?.kind === 'block' ? circuit.children[0] : undefined;
    return step?.kind === 'exercise' ? step.sets[setIndex] : undefined;
  };
  return { saveRoutine, savedSet };
}

describe('Exercise step editor (S2-20)', () => {
  it('shows the exercise name, the "Custom" badge for custom exercises and the mode switch', async () => {
    await open(anExerciseStep().forExercise(MY_CURL.item.id).reps().withSets(aSet().reps(10)));

    const row = await stepRow('My curl');
    expect(within(row).getByText('Custom')).toBeOnTheScreen();
    expect(within(row).getByRole('radio', { name: 'Reps mode, My curl' })).toBeChecked();
    expect(within(row).getByRole('radio', { name: 'Timed mode, My curl' })).not.toBeChecked();
  });

  it('offers reps (empty = "until done") in reps mode, plus a field per tracked metric', async () => {
    await open(
      anExerciseStep().forExercise(BODYWEIGHT_SQUAT.item.id).reps().withSets(aSet().withoutReps()),
    );

    await stepRow('Bodyweight Squat');
    const reps = screen.getByLabelText('Reps, set 1, Bodyweight Squat');
    expect(reps).toHaveDisplayValue('');
    expect(reps.props.placeholder).toBe('until done');
    expect(screen.getByLabelText('Weight, set 1, Bodyweight Squat (kg)')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Work duration/)).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Rest after, set 1, Bodyweight Squat')).toBeOnTheScreen();
  });

  it('offers the work duration in timed mode, and distance / weight for what the exercise tracks', async () => {
    await open(
      anExerciseStep()
        .forExercise(SLED.item.id)
        .timed()
        .withSets(aSet().withoutReps().duration(45)),
    );

    await stepRow('Sled push');
    expect(screen.getByLabelText('Work duration, set 1, Sled push')).toHaveDisplayValue('0:45');
    expect(screen.getByLabelText('Weight, set 1, Sled push (kg)')).toBeOnTheScreen();
    expect(screen.getByLabelText('Distance, set 1, Sled push (m)')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Reps, set 1/)).not.toBeOnTheScreen();
  });

  it('keeps showing a target the exercise no longer tracks, with a hint (A12)', async () => {
    await open(
      anExerciseStep()
        .forExercise(PUSHUPS.item.id)
        .reps()
        .withSets(aSet().reps(10).weight(20, 'kg')),
    );

    const row = await stepRow('Pushups');
    expect(screen.getByLabelText('Weight, set 1, Pushups (kg)')).toHaveDisplayValue('20');
    expect(within(row).getByText('Not tracked by this exercise')).toBeOnTheScreen();
  });

  it('switching to timed keeps every target and fills a missing work duration with the default', async () => {
    await open(anExerciseStep().forExercise(PUSHUPS.item.id).reps().withSets(aSet().reps(12)));
    await stepRow('Pushups');

    await fireEvent.press(screen.getByRole('radio', { name: 'Timed mode, Pushups' }));

    expect(screen.getByLabelText('Work duration, set 1, Pushups')).toHaveDisplayValue('0:30');
    expect(screen.getByLabelText('Reps, set 1, Pushups')).toHaveDisplayValue('12');
  });

  it('Add set copies the last set; Remove set removes that set; the only set cannot be removed', async () => {
    await open(
      anExerciseStep().forExercise(PUSHUPS.item.id).reps().withSets(aSet().reps(10).restAfter(90)),
    );
    await stepRow('Pushups');
    expect(screen.getByRole('button', { name: 'Remove set 1, Pushups' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Add set, Pushups' }));

    expect(screen.getByLabelText('Reps, set 2, Pushups')).toHaveDisplayValue('10');
    expect(screen.getByLabelText('Rest after, set 2, Pushups')).toHaveDisplayValue('1:30');
    await fireEvent.changeText(screen.getByLabelText('Reps, set 2, Pushups'), '8');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove set 1, Pushups' }));
    expect(screen.getByLabelText('Reps, set 1, Pushups')).toHaveDisplayValue('8');
    expect(screen.queryByLabelText('Reps, set 2, Pushups')).not.toBeOnTheScreen();
  });

  it('enters and shows weights in the preferred unit; the stored value round-trips (S2-14)', async () => {
    await open(
      anExerciseStep().forExercise(BODYWEIGHT_SQUAT.item.id).reps().withSets(aSet().reps(5)),
      {
        units: { weight: 'lb', distance: 'metric' },
      },
    );
    await stepRow('Bodyweight Squat');

    await fireEvent.changeText(
      await screen.findByLabelText('Weight, set 1, Bodyweight Squat (lb)'),
      '135',
    );

    expect(screen.getByLabelText('Weight, set 1, Bodyweight Squat (lb)')).toHaveDisplayValue('135');
  });

  it('Change exercise refers the step to the picked exercise and keeps mode, sets and targets', async () => {
    await open(
      anExerciseStep()
        .forExercise(PUSHUPS.item.id)
        .timed()
        .withSets(aSet().withoutReps().duration(40)),
    );
    await stepRow('Pushups');

    await fireEvent.press(screen.getByRole('button', { name: 'Change exercise, Pushups' }));
    const picker = await screen.findByLabelText('Exercise picker');
    await fireEvent.press(await within(picker).findByRole('button', { name: /^Sled push/ }));

    await stepRow('Sled push');
    expect(screen.getByRole('radio', { name: 'Timed mode, Sled push' })).toBeChecked();
    expect(screen.getByLabelText('Work duration, set 1, Sled push')).toHaveDisplayValue('0:40');
  });

  it('shows an archived exercise as "(deleted)" and offers Change exercise (decision Q2)', async () => {
    await open(anExerciseStep().forExercise(OLD_PRESS.item.id).reps().withSets(aSet().reps(5)));

    await stepRow('Old press (deleted)');
    expect(
      screen.getByRole('button', { name: 'Change exercise, Old press (deleted)' }),
    ).toBeOnTheScreen();
  });

  it('shows "Exercise not found" for an unknown exercise, with Change exercise', async () => {
    await open(anExerciseStep().forExercise('gone').reps().withSets(aSet().reps(5)));

    await stepRow('Exercise not found');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Change exercise, Exercise not found' }),
      ).toBeOnTheScreen(),
    );
  });

  describe('editing targets (S2-14, S2-15)', () => {
    const sled = () =>
      anExerciseStep()
        .forExercise(SLED.item.id)
        .timed()
        .withSets(aSet().withoutReps().duration(45).weight(20, 'kg').distance(400, 'm'));

    it('enters a distance in the chosen unit and shows it in km from 1 km (A6)', async () => {
      const { saveRoutine, savedSet } = recordingSave();
      await open(sled(), { overrides: { saveRoutine } });
      await stepRow('Sled push');

      await fireEvent.press(screen.getByRole('radio', { name: 'km, Distance, set 1, Sled push' }));
      await fireEvent.changeText(screen.getByLabelText('Distance, set 1, Sled push (km)'), '1,5');

      expect(screen.getByLabelText('Distance, set 1, Sled push (km)')).toHaveDisplayValue('1,5');
      const set = await savedSet();
      expect(set?.target.distance && distanceIn(set.target.distance, 'm')).toBe(1500);
    });

    it('clearing a duration, weight or distance target removes it', async () => {
      const { saveRoutine, savedSet } = recordingSave();
      await open(sled(), { overrides: { saveRoutine } });
      await stepRow('Sled push');

      await fireEvent.changeText(screen.getByLabelText('Work duration, set 1, Sled push'), '');
      await fireEvent.changeText(screen.getByLabelText('Weight, set 1, Sled push (kg)'), '');
      await fireEvent.changeText(screen.getByLabelText('Distance, set 1, Sled push (m)'), '');

      expect((await savedSet())?.target).toEqual({});
    });

    it('stores the rest after a set, and an emptied rest after as no rest', async () => {
      const { saveRoutine, savedSet } = recordingSave();
      await open(sled(), { overrides: { saveRoutine } });
      await stepRow('Sled push');
      const restAfter = () => screen.getByLabelText('Rest after, set 1, Sled push');

      await fireEvent.changeText(restAfter(), '1:15');
      const withRest = await savedSet();
      await fireEvent.changeText(restAfter(), '');
      const withoutRest = await savedSet();

      expect(withRest && toSeconds(withRest.restAfter)).toBe(75);
      expect(withoutRest && toSeconds(withoutRest.restAfter)).toBe(0);
    });

    it('a number too large for the domain changes no target (the domain validates)', async () => {
      const { saveRoutine, savedSet } = recordingSave();
      await open(
        sled().withSets(
          aSet().withoutReps().duration(45).weight(20, 'kg').distance(400, 'm').restAfter(30),
        ),
        {
          overrides: { saveRoutine },
        },
      );
      await stepRow('Sled push');

      for (const label of [
        'Work duration, set 1, Sled push',
        'Weight, set 1, Sled push (kg)',
        'Distance, set 1, Sled push (m)',
        'Rest after, set 1, Sled push',
      ]) {
        await fireEvent.changeText(screen.getByLabelText(label), TOO_LARGE);
      }

      const set = await savedSet();
      expect(set?.target.duration && toSeconds(set.target.duration)).toBe(45);
      expect(set?.target.weight && weightIn(set.target.weight, 'kg')).toBe(20);
      expect(set?.target.distance && distanceIn(set.target.distance, 'm')).toBe(400);
      expect(set && toSeconds(set.restAfter)).toBe(30);
    });
  });
});
