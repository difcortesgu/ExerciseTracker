import '@test/support/routine-animation-harness';
import { act, fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { domainError } from '@shared/domain/domain-error';
import { lightTheme } from '@shared/ui';
import { err, ok, type Result } from '@shared/domain/result';
import { aRoutineListItem } from '@test/builders/routine-dtos.builder';
import { routineIdOf } from '@test/builders/routine-ids';
import { pendingCalls } from '@test/support/exercise-screen-harness';
import { renderRoutinesApp, stubbedRoutineHarness } from '@test/support/routine-app-harness';

import type { RoutineListItem } from '../application/routine-dtos';
import type { ListRoutinesError, RoutineLookupError } from '../application/routine-errors';
import type { ListRoutines } from '../application/list-routines';

type ListResult = Result<readonly RoutineListItem[], ListRoutinesError>;

const demo = aRoutineListItem().withId('demo').named('Demo circuit').withExerciseCount(2).build();
const draft = aRoutineListItem().withId('draft').named('').draft(3).withExerciseCount(1).build();
const storageFailed = domainError('routines.storageFailed', 'SQLITE_BUSY');

/** A ListRoutines stub answering each call with the next list (the last one repeats). */
function listing(...answers: readonly (readonly RoutineListItem[])[]): ListRoutines & {
  readonly calls: () => number;
} {
  let calls = 0;
  const list = () => {
    const answer = answers[Math.min(calls, answers.length - 1)] ?? [];
    calls += 1;
    return Promise.resolve(ok(answer));
  };
  return Object.assign(list, { calls: () => calls });
}

/** The editor stays loading: these tests are about the list, not the editor. */
const editorNeverLoads = () => new Promise<never>(() => undefined);

async function renderList(listRoutines: ListRoutines, overrides = {}) {
  const harness = stubbedRoutineHarness({
    overrides: { listRoutines, getRoutine: editorNeverLoads, ...overrides },
  });
  return renderRoutinesApp(harness.container);
}

const row = (name: RegExp) => screen.findByRole('button', { name });

/**
 * Puts a finger down without lifting it (the native responder's touch start, as in the shared
 * Button test): `fireEvent.press` releases at once, so the pressed look could not be observed.
 */
const startTouch = (element: ReturnType<typeof screen.getByRole>) =>
  fireEvent(element, 'responderGrant', {
    nativeEvent: { timestamp: 0, touches: [], changedTouches: [] },
    persist: () => undefined,
    currentTarget: { measure: () => undefined },
  });

describe('RoutinesScreen — the Routines tab (S2-16)', () => {
  it('shows "No routines yet" with New routine when there are none, and no placeholder', async () => {
    await renderList(listing([]));

    expect(await screen.findByText('No routines yet')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'New routine' })).toBeOnTheScreen();
    expect(screen.queryByText(/coming soon/i)).not.toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Routines' })).toBeOnTheScreen();
  });

  it('lists each routine with its name, status and number of exercises, in the use case’s order', async () => {
    await renderList(listing([demo, draft]));

    const demoRow = await row(/^Demo circuit/);
    expect(demoRow).toHaveTextContent(/Ready · about 8 min/);
    expect(demoRow).toHaveTextContent(/2 exercises/);
    const draftRow = screen.getByRole('button', { name: /^Untitled routine/ });
    expect(draftRow).toHaveTextContent(/Draft · 3 problems/);
    expect(draftRow).toHaveTextContent(/1 exercise/);
    const names = screen
      .getAllByTestId('routine-row')
      .map((element) => element.props.accessibilityLabel as string);
    expect(names).toEqual([
      'Demo circuit, Ready · about 8 min, 2 exercises',
      'Untitled routine, Draft · 3 problems, 1 exercise',
    ]);
  });

  it('dims a row and its More button while pressed, so the tap is visibly registered', async () => {
    await renderList(listing([demo]));
    const demoRow = await row(/^Demo circuit/);
    const more = screen.getByRole('button', { name: "More actions for 'Demo circuit'" });

    await startTouch(demoRow);
    await startTouch(more);

    expect(demoRow).toHaveStyle({ opacity: lightTheme.interaction.pressedOpacity });
    expect(more).toHaveStyle({ opacity: lightTheme.interaction.pressedOpacity });
  });

  it('opens the editor of a tapped routine', async () => {
    const view = await renderList(listing([demo]));

    await fireEvent.press(await row(/^Demo circuit/));

    await waitFor(() => expect(view.getPathname()).toBe('/routines/demo'));
  });

  it('opens a new routine from New routine', async () => {
    const view = await renderList(listing([]));

    await fireEvent.press(await screen.findByRole('button', { name: 'New routine' }));

    await waitFor(() => expect(view.getPathname()).toBe('/routines/new'));
  });

  describe('row actions', () => {
    const openActions = async (name: string) => {
      await fireEvent.press(
        await screen.findByRole('button', { name: `More actions for '${name}'` }),
      );
      return screen.findByLabelText(`Actions for '${name}'`);
    };

    it('duplicates a routine and shows the refreshed list with the copy', async () => {
      const copy = aRoutineListItem().withId('copy').named('Demo circuit (copy)').build();
      const duplicateRoutine = jest.fn(() => Promise.resolve(ok(routineIdOf('copy'))));
      await renderList(listing([demo], [copy, demo]), { duplicateRoutine });

      const actions = await openActions('Demo circuit');
      await fireEvent.press(within(actions).getByRole('button', { name: 'Duplicate' }));

      expect(duplicateRoutine).toHaveBeenCalledWith(routineIdOf('demo'));
      expect(await row(/^Demo circuit \(copy\)/)).toBeOnTheScreen();
      expect(screen.getAllByTestId('routine-row')).toHaveLength(2);
    });

    it('asks before deleting; Cancel keeps the routine', async () => {
      const deleteRoutine = jest.fn(() => Promise.resolve(ok(undefined)));
      await renderList(listing([demo]), { deleteRoutine });

      const actions = await openActions('Demo circuit');
      await fireEvent.press(within(actions).getByRole('button', { name: 'Delete' }));
      expect(
        await screen.findByRole('header', { name: "Delete 'Demo circuit'?" }),
      ).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

      expect(deleteRoutine).not.toHaveBeenCalled();
      expect(
        screen.queryByRole('header', { name: "Delete 'Demo circuit'?" }),
      ).not.toBeOnTheScreen();
      expect(screen.getByRole('button', { name: /^Demo circuit/ })).toBeOnTheScreen();
    });

    it('deletes after confirmation and refreshes the list', async () => {
      const deleteRoutine = jest.fn(() => Promise.resolve(ok(undefined)));
      await renderList(listing([demo], []), { deleteRoutine });

      const actions = await openActions('Demo circuit');
      await fireEvent.press(within(actions).getByRole('button', { name: 'Delete' }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Delete routine' }));

      expect(deleteRoutine).toHaveBeenCalledWith(routineIdOf('demo'));
      expect(await screen.findByText('No routines yet')).toBeOnTheScreen();
    });

    it('closing the actions changes nothing', async () => {
      await renderList(listing([demo]));

      const actions = await openActions('Demo circuit');
      await fireEvent.press(within(actions).getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByLabelText("Actions for 'Demo circuit'")).not.toBeOnTheScreen();
    });

    it('says when an action failed and refreshes the list', async () => {
      const failed: Result<void, RoutineLookupError> = err(storageFailed);
      const list = listing([demo]);
      await renderList(list, { deleteRoutine: () => Promise.resolve(failed) });

      const actions = await openActions('Demo circuit');
      await fireEvent.press(within(actions).getByRole('button', { name: 'Delete' }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Delete routine' }));

      expect(await screen.findByText('Could not delete the routine.')).toBeOnTheScreen();
      expect(list.calls()).toBe(2);
    });
  });

  describe('loading and failure', () => {
    it('shows a loading state while the routines are read', async () => {
      const { fn } = pendingCalls<[], ListResult>();
      await renderList(fn);

      expect(screen.getByLabelText('Loading routines')).toBeOnTheScreen();
    });

    it('shows the error with Retry when reading failed (S1-07)', async () => {
      const answers: ListResult[] = [err(storageFailed), ok([demo])];
      await renderList(() => Promise.resolve(answers.shift() ?? ok([])));

      expect(await screen.findByLabelText('Could not load routines')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

      expect(await row(/^Demo circuit/)).toBeOnTheScreen();
    });
  });

  it('reflects changes made in the editor when coming back to the tab', async () => {
    const renamed = aRoutineListItem().withId('demo').named('Renamed circuit').build();
    await renderList(listing([demo], [renamed]));

    await fireEvent.press(await row(/^Demo circuit/));
    await act(() => router.back());

    expect(await row(/^Renamed circuit/)).toBeOnTheScreen();
  });
});
