import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { err, ok } from '@shared/domain/result';
import {
  exerciseContainer,
  libraryItems,
  pendingCalls,
  seedFailed,
  withContainer,
} from '@test/support/exercise-screen-harness';
import { searchingFind } from '@test/support/exercise-library-harness';

import type { ExerciseListItem, ExerciseSearchQuery } from '../application/exercise-dtos';
import type { FindExercises } from '../application/find-exercises';
import type { ExerciseLibraryError } from '../application/library-errors';
import type { Result } from '@shared/domain/result';

import { ExercisePicker } from './exercise-picker';

type FindResult = Result<readonly ExerciseListItem[], ExerciseLibraryError>;

async function renderPicker(
  findExercises: FindExercises = searchingFind().findExercises,
  handlers: { onPick?: (item: ExerciseListItem) => void; onCancel?: () => void } = {},
) {
  await render(
    <ExercisePicker
      visible
      onPick={handlers.onPick ?? (() => undefined)}
      onCancel={handlers.onCancel ?? (() => undefined)}
    />,
    { wrapper: withContainer(exerciseContainer({ findExercises })) },
  );
  return screen.getByLabelText('Exercise picker');
}

describe('ExercisePicker — pick an exercise from the library (S2-21)', () => {
  it('shows the library with the search field and the filters of the Exercises tab', async () => {
    const picker = await renderPicker();

    expect(within(picker).getByRole('header', { name: 'Choose an exercise' })).toBeOnTheScreen();
    expect(within(picker).getByLabelText('Search exercises')).toBeOnTheScreen();
    for (const filter of ['Muscle', 'Equipment', 'Category']) {
      expect(within(picker).getByRole('button', { name: filter })).toBeOnTheScreen();
    }
    expect(await within(picker).findByRole('button', { name: /^Barbell Squat/ })).toBeOnTheScreen();
  });

  it('searches through the library use case, in the library’s order (no matching of its own)', async () => {
    const { findExercises, queries } = searchingFind();
    const picker = await renderPicker(findExercises);

    await fireEvent.changeText(within(picker).getByLabelText('Search exercises'), 'goblet');

    await waitFor(() =>
      expect(
        within(picker).queryByRole('button', { name: /^Barbell Squat/ }),
      ).not.toBeOnTheScreen(),
    );
    expect(within(picker).getByRole('button', { name: /^My Goblet Squat/ })).toBeOnTheScreen();
    expect(queries.at(-1)).toEqual<ExerciseSearchQuery>({
      text: 'goblet',
      muscles: [],
      equipment: [],
      categories: [],
    });
  });

  it('marks custom exercises with the "Custom" badge', async () => {
    const picker = await renderPicker();

    const custom = await within(picker).findByRole('button', { name: /^My Goblet Squat/ });

    expect(within(custom).getByText('Custom')).toBeOnTheScreen();
  });

  it('hands the tapped exercise to the caller', async () => {
    const onPick = jest.fn();
    const picker = await renderPicker(undefined, { onPick });

    await fireEvent.press(await within(picker).findByRole('button', { name: /^Barbell Squat/ }));

    expect(onPick).toHaveBeenCalledWith(libraryItems[0]);
  });

  it('can be cancelled without picking anything', async () => {
    const onPick = jest.fn();
    const onCancel = jest.fn();
    const picker = await renderPicker(undefined, { onPick, onCancel });

    await fireEvent.press(within(picker).getByRole('button', { name: 'Cancel' }));

    expect(onCancel).toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('shows the library’s loading state while it is being prepared (seeding, S1-13)', async () => {
    const { fn } = pendingCalls<[ExerciseSearchQuery], FindResult>();
    const picker = await renderPicker(fn);

    expect(within(picker).getByLabelText('Loading exercises')).toBeOnTheScreen();
  });

  it('shows the library’s error with Retry when it failed', async () => {
    const answers: FindResult[] = [err(seedFailed), ok(libraryItems)];
    const findExercises: FindExercises = () => Promise.resolve(answers.shift() ?? ok([]));
    const picker = await renderPicker(findExercises);

    expect(await within(picker).findByLabelText('Could not load exercises')).toBeOnTheScreen();
    await fireEvent.press(within(picker).getByRole('button', { name: 'Retry' }));

    expect(await within(picker).findByRole('button', { name: /^Barbell Squat/ })).toBeOnTheScreen();
  });

  it('renders nothing while hidden', async () => {
    await render(
      <ExercisePicker visible={false} onPick={() => undefined} onCancel={() => undefined} />,
      {
        wrapper: withContainer(exerciseContainer()),
      },
    );

    expect(screen.queryByLabelText('Exercise picker')).not.toBeOnTheScreen();
  });
});
