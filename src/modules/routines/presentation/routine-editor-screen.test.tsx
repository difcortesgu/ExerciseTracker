import '@test/support/routine-animation-harness';
import { act, fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { aRoutineCheck } from '@test/builders/routine-dtos.builder';
import { aBlock, anExerciseStep, aRoutine } from '@test/builders/routine.builder';
import { pendingCalls } from '@test/support/exercise-screen-harness';
import {
  PUSHUPS,
  renderRoutineEditor,
  renderRoutinesApp,
  stubbedRoutineHarness,
  type RoutineHarnessOptions,
  type RoutineUseCases,
} from '@test/support/routine-app-harness';

import type { Routine } from '../domain/routine';
import type { GetRoutine } from '../application/get-routine';
import type { SaveRoutine } from '../application/save-routine';

const demo = (): Routine =>
  aRoutine()
    .withId('demo')
    .named('Demo circuit')
    .withNotes('Warm up first')
    .with(
      aBlock()
        .withId('circuit')
        .label('Circuit')
        .repeat(3)
        .with(anExerciseStep().withId('pushups').forExercise(PUSHUPS.item.id)),
    )
    .build();

const draftCheck = () => aRoutineCheck().draft().build();

const openEditor = (
  routine: Routine = demo(),
  overrides: Partial<RoutineUseCases> = {},
  options: RoutineHarnessOptions = {},
) => renderRoutineEditor(routine, { ...options, overrides });

describe('Routine editor — name, notes, save, discard, problems (S2-17)', () => {
  describe('opening', () => {
    it('opens a new, empty routine from New routine', async () => {
      const harness = stubbedRoutineHarness();
      await renderRoutinesApp(harness.container);

      await fireEvent.press(await screen.findByRole('button', { name: 'New routine' }));

      expect(await screen.findByLabelText('Routine name')).toHaveDisplayValue('');
      expect(screen.getByLabelText('Notes')).toHaveDisplayValue('');
      expect(screen.getByRole('button', { name: 'Add to top level' })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Save' })).toBeOnTheScreen();
    });

    it('shows a stored routine’s name, notes, top-level nodes and status', async () => {
      await openEditor();

      expect(screen.getByLabelText('Routine name')).toHaveDisplayValue('Demo circuit');
      expect(screen.getByLabelText('Notes')).toHaveDisplayValue('Warm up first');
      expect(screen.getByLabelText("Block 'Circuit', level 1, 3 rounds")).toBeOnTheScreen();
      await waitFor(() =>
        expect(screen.getByLabelText('Routine status')).toHaveTextContent(
          'Ready · about 7 min 48 s',
        ),
      );
    });

    it('shows a loading state while the routine is read', async () => {
      const { fn } = pendingCalls<[], never>();
      const harness = stubbedRoutineHarness({ overrides: { getRoutine: fn } });
      await renderRoutinesApp(harness.container, '/routines/demo');

      expect(screen.getByLabelText('Loading routine')).toBeOnTheScreen();
    });

    it('says "Routine not found" with a way back for an unknown routine', async () => {
      const harness = stubbedRoutineHarness({
        overrides: {
          getRoutine: () => Promise.resolve(err(domainError('routines.notFound', 'gone'))),
        },
      });
      const view = await renderRoutinesApp(harness.container, '/routines/gone');

      expect(await screen.findByRole('header', { name: 'Routine not found' })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Back to routines' }));

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
    });

    it('says "Routine not found" for a link whose id is not valid, without reading', async () => {
      const getRoutine = jest.fn<ReturnType<GetRoutine>, Parameters<GetRoutine>>(() =>
        Promise.resolve(ok(demo())),
      );
      const harness = stubbedRoutineHarness({ overrides: { getRoutine } });
      const view = await renderRoutinesApp(harness.container, '/routines/%20');

      expect(await screen.findByRole('header', { name: 'Routine not found' })).toBeOnTheScreen();
      expect(getRoutine).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole('button', { name: 'Back to routines' }));

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
    });

    it('goes back to where it was opened from when the routine is not found', async () => {
      const harness = stubbedRoutineHarness({
        overrides: {
          getRoutine: () => Promise.resolve(err(domainError('routines.notFound', 'gone'))),
        },
      });
      const view = await renderRoutinesApp(harness.container, '/routines');
      await act(() => router.push('/routines/gone'));

      await fireEvent.press(await screen.findByRole('button', { name: 'Back to routines' }));

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
      expect(await screen.findByRole('button', { name: 'New routine' })).toBeOnTheScreen();
    });

    it('shows the error with Retry when reading failed', async () => {
      const answers = [err(domainError('routines.storageFailed', 'busy')), ok(demo())];
      const harness = stubbedRoutineHarness({
        overrides: { getRoutine: () => Promise.resolve(answers.shift() ?? ok(demo())) },
      });
      await renderRoutinesApp(harness.container, '/routines/demo');

      expect(await screen.findByLabelText('Could not open the routine')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

      expect(await screen.findByLabelText('Routine name')).toHaveDisplayValue('Demo circuit');
    });
  });

  describe('saving (D6)', () => {
    it('saves the edited routine, confirms it and shows the stored status', async () => {
      const saveRoutine: jest.MockedFunction<SaveRoutine> = jest.fn((routine) =>
        Promise.resolve(ok({ routine, check: aRoutineCheck().build() })),
      );
      await openEditor(demo(), { saveRoutine });

      await fireEvent.changeText(screen.getByLabelText('Routine name'), 'Morning circuit');
      await fireEvent.changeText(screen.getByLabelText('Notes'), 'Slow tempo');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Saved')).toBeOnTheScreen();
      expect(saveRoutine).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Morning circuit', notes: 'Slow tempo' }),
      );
    });

    it('saves a draft too: validation never blocks saving', async () => {
      const saveRoutine: jest.MockedFunction<SaveRoutine> = jest.fn((routine) =>
        Promise.resolve(ok({ routine, check: draftCheck() })),
      );
      await openEditor(demo(), {
        saveRoutine,
        checkRoutine: () => Promise.resolve(ok(draftCheck())),
      });

      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Saved')).toBeOnTheScreen();
      expect(saveRoutine).toHaveBeenCalled();
    });

    it('shows the domain’s message next to a name that is too long, and keeps the edits', async () => {
      const issue = {
        ...domainError('routines.nameTooLong', 'Use at most 80 characters.'),
        field: 'name' as const,
      };
      await openEditor(demo(), {
        saveRoutine: () =>
          Promise.resolve(
            err({ ...domainError('routines.invalidDetails', 'details'), issues: [issue] }),
          ),
      });

      await fireEvent.changeText(screen.getByLabelText('Routine name'), 'x'.repeat(81));
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Use at most 80 characters.')).toBeOnTheScreen();
      expect(screen.getByLabelText('Routine name')).toHaveDisplayValue('x'.repeat(81));
    });

    it('says when saving failed', async () => {
      await openEditor(demo(), {
        saveRoutine: () => Promise.resolve(err(domainError('routines.storageFailed', 'disk full'))),
      });

      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

      expect(
        await screen.findByText(
          'Your routines could not be read or saved on this phone. Try again.',
        ),
      ).toBeOnTheScreen();
    });
  });

  describe('problems of a draft', () => {
    it('shows "Draft · n problems" and lists each problem with the domain’s message', async () => {
      await openEditor(demo(), { checkRoutine: () => Promise.resolve(ok(draftCheck())) });

      const status = await screen.findByLabelText('Routine status');
      await waitFor(() => expect(status).toHaveTextContent('Draft · 1 problem'));
      await fireEvent.press(screen.getByRole('button', { name: 'Show 1 problem' }));

      expect(
        screen.getByRole('button', {
          name: /^A block needs at least one exercise, rest or block\./,
        }),
      ).toBeOnTheScreen();
    });

    it('shows a problem inline at its node', async () => {
      const empty = aRoutine()
        .withId('demo')
        .named('Empty')
        .with(aBlock().withId('empty').label('Warm-up').withNoChildren())
        .build();
      await openEditor(empty, { checkRoutine: () => Promise.resolve(ok(draftCheck())) });

      const block = screen.getByTestId('node-row-empty');
      expect(
        await within(block).findByText('A block needs at least one exercise, rest or block.'),
      ).toBeOnTheScreen();
    });

    it('tapping a problem expands collapsed blocks around its node and highlights it', async () => {
      const empty = aRoutine()
        .withId('demo')
        .named('Nested')
        .with(
          aBlock()
            .withId('outer')
            .label('Outer')
            .with(aBlock().withId('empty').label('Warm-up').withNoChildren()),
        )
        .build();
      const check = aRoutineCheck().draft().build();
      const issues =
        check.status === 'draft' ? check.issues.map((issue) => ({ ...issue, path: [0, 0] })) : [];
      await openEditor(empty, {
        checkRoutine: () => Promise.resolve(ok({ status: 'draft', issues, exercises: new Map() })),
      });
      await fireEvent.press(screen.getByRole('button', { name: "Collapse 'Outer'" }));
      expect(screen.queryByTestId('node-row-empty')).not.toBeOnTheScreen();

      await fireEvent.press(await screen.findByRole('button', { name: 'Show 1 problem' }));
      await fireEvent.press(screen.getByRole('button', { name: /^A block needs at least one/ }));

      expect(await screen.findByTestId('node-row-empty')).toBeSelected();
    });
  });

  describe('leaving with unsaved changes', () => {
    it('leaves without asking when nothing changed', async () => {
      const { view } = await openEditor();

      await act(() => router.back());

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
    });

    it('asks "Discard changes?"; Keep editing stays, Discard leaves without saving', async () => {
      const saveRoutine = jest.fn();
      const { view } = await openEditor(demo(), { saveRoutine });
      await fireEvent.changeText(screen.getByLabelText('Routine name'), 'Changed');

      await act(() => router.back());
      expect(await screen.findByRole('header', { name: 'Discard changes?' })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
      expect(screen.getByLabelText('Routine name')).toHaveDisplayValue('Changed');

      await act(() => router.back());
      await fireEvent.press(await screen.findByRole('button', { name: 'Discard' }));

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
      expect(saveRoutine).not.toHaveBeenCalled();
    });

    it('leaves without asking after saving', async () => {
      const { view } = await openEditor(demo(), {
        saveRoutine: (routine) => Promise.resolve(ok({ routine, check: aRoutineCheck().build() })),
      });
      await fireEvent.changeText(screen.getByLabelText('Routine name'), 'Changed');
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      await screen.findByText('Saved');

      await act(() => router.back());

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
    });
  });
});
