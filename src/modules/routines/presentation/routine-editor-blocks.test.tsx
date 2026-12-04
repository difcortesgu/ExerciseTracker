import '@test/support/routine-animation-harness';
import { act, fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { aBlock, anExerciseStep, aRestStep, aRoutine } from '@test/builders/routine.builder';
import type { BlockBuilder, NodeBuilder } from '@test/builders/routine.builder';
import { PUSHUPS, renderRoutineEditor } from '@test/support/routine-app-harness';

import type { Routine } from '../domain/routine';

import { MAX_MOUNTED_EDITOR_ROWS } from './routine-editor-view';

/** A number with more digits than a double can hold: parsed as Infinity, which the domain rejects. */
const TOO_LARGE = '9'.repeat(400);

const routineWith = (...nodes: readonly NodeBuilder[]): Routine =>
  aRoutine()
    .withId('blocks')
    .named('Blocks')
    .with(...nodes)
    .build();

const circuit = (): BlockBuilder =>
  aBlock()
    .withId('circuit')
    .label('Circuit')
    .repeat(3)
    .restBetweenRounds(90)
    .with(
      anExerciseStep().withId('pushups').forExercise(PUSHUPS.item.id),
      aBlock().withId('inner').label('Inner').with(aRestStep().withId('inner-rest').duration(20)),
    );

async function add(target: string, kind: string): Promise<void> {
  await fireEvent.press(screen.getByRole('button', { name: target }));
  const menu = await screen.findByLabelText('Add menu');
  await fireEvent.press(within(menu).getByRole('button', { name: kind }));
}

describe('Nested block editor (S2-18)', () => {
  describe('adding', () => {
    it('offers Exercise, Rest, Block and From template from any Add', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      await fireEvent.press(screen.getByRole('button', { name: "Add to 'Circuit'" }));

      const menu = await screen.findByLabelText('Add menu');
      for (const choice of ['Exercise', 'Rest', 'Block', 'From template', 'Cancel']) {
        expect(within(menu).getByRole('button', { name: choice })).toBeOnTheScreen();
      }
      expect(within(menu).getByRole('header', { name: 'Add to Circuit' })).toBeOnTheScreen();
    });

    it('adds a block with the domain defaults, expanded, as the last top-level node', async () => {
      await renderRoutineEditor(routineWith());

      await add('Add to top level', 'Block');

      expect(await screen.findByLabelText('Block, level 1, 3 rounds')).toBeOnTheScreen();
      expect(screen.getByLabelText('Rounds, Block')).toHaveDisplayValue('3');
      expect(screen.getByRole('button', { name: "Add to 'Block'" })).toBeOnTheScreen();
    });

    it('adds a rest of 1 min (the default) inside the chosen block', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      await add("Add to 'Circuit'", 'Rest');

      expect(await screen.findByText('Rest 1 min')).toBeOnTheScreen();
    });

    it('cancelling the Add menu adds nothing', async () => {
      await renderRoutineEditor(routineWith());

      await add('Add to top level', 'Cancel');

      expect(screen.queryByLabelText('Add menu')).not.toBeOnTheScreen();
      expect(screen.queryAllByTestId(/^node-row-/)).toHaveLength(0);
    });

    it('Add → Exercise opens the picker first; cancelling it adds no step', async () => {
      await renderRoutineEditor(routineWith());

      await add('Add to top level', 'Exercise');
      const picker = await screen.findByLabelText('Exercise picker');
      await fireEvent.press(within(picker).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByLabelText('Exercise picker')).not.toBeOnTheScreen());
      expect(screen.queryAllByTestId(/^node-row-/)).toHaveLength(0);
    });

    it('Add → Exercise adds the picked exercise with its default mode (S2-21)', async () => {
      await renderRoutineEditor(routineWith());

      await add('Add to top level', 'Exercise');
      const picker = await screen.findByLabelText('Exercise picker');
      await fireEvent.press(await within(picker).findByRole('button', { name: /^Pushups/ }));

      expect(await screen.findByRole('radio', { name: 'Reps mode, Pushups' })).toBeChecked();
    });
  });

  describe('showing and editing blocks', () => {
    it('shows the label, rounds and rest between rounds, with inputs for each', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      const header = screen.getByLabelText("Block 'Circuit', level 1, 3 rounds");
      expect(header).toHaveTextContent(/Circuit/);
      expect(header).toHaveTextContent(/3 rounds/);
      expect(header).toHaveTextContent(/1 min 30 s rest between rounds/);
      expect(screen.getByLabelText('Label, Circuit')).toHaveDisplayValue('Circuit');
      expect(screen.getByLabelText('Rest between rounds, Circuit')).toHaveDisplayValue('1:30');
    });

    it('hides the rest between rounds when there is none, and names an unlabelled block "Block"', async () => {
      await renderRoutineEditor(routineWith(aBlock().withId('plain').repeat(2)));

      const header = screen.getByLabelText('Block, level 1, 2 rounds');
      expect(header).not.toHaveTextContent(/rest between rounds/);
    });

    it('applies edits of label, rounds and rest between rounds', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      await fireEvent.changeText(screen.getByLabelText('Rounds, Circuit'), '5');
      await fireEvent.changeText(screen.getByLabelText('Rest between rounds, Circuit'), '45');
      await fireEvent.changeText(screen.getByLabelText('Label, Circuit'), 'Main');

      const header = screen.getByLabelText("Block 'Main', level 1, 5 rounds");
      expect(header).toHaveTextContent(/45 s rest between rounds/);
    });

    it('keeps the rest between rounds when the domain rejects the typed duration', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      await fireEvent.changeText(screen.getByLabelText('Rest between rounds, Circuit'), TOO_LARGE);

      expect(screen.getByLabelText("Block 'Circuit', level 1, 3 rounds")).toHaveTextContent(
        /1 min 30 s rest between rounds/,
      );
    });

    it('caps the label at the domain limit (A3)', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      expect(screen.getByLabelText('Label, Circuit').props.maxLength).toBe(40);
    });

    it('announces each nested level and indents it further', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      expect(screen.getByLabelText("Block 'Inner', level 2, 1 round")).toBeOnTheScreen();
      const outer = screen.getByTestId('node-row-circuit');
      const inner = screen.getByTestId('node-row-inner');
      const restRow = screen.getByTestId('node-row-inner-rest');
      const indentOf = (element: typeof outer): number => {
        const style = [element.props.style].flat() as readonly { marginLeft?: number }[];
        return style.reduce((found, item) => item.marginLeft ?? found, 0);
      };
      expect(indentOf(inner)).toBeGreaterThan(indentOf(outer));
      expect(indentOf(restRow)).toBeGreaterThan(indentOf(inner));
    });
  });

  describe('collapsing (A11)', () => {
    it('hides the children behind a one-line summary; Expand shows them again', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      await fireEvent.press(screen.getByRole('button', { name: "Collapse 'Circuit'" }));

      expect(screen.queryByTestId('node-row-pushups')).not.toBeOnTheScreen();
      expect(screen.getByLabelText("Block 'Circuit', level 1, 3 rounds")).toHaveTextContent(
        /3 rounds · 2 items/,
      );
      await fireEvent.press(screen.getByRole('button', { name: "Expand 'Circuit'" }));
      expect(screen.getByTestId('node-row-pushups')).toBeOnTheScreen();
    });

    it('collapsing is not an unsaved change', async () => {
      const { view } = await renderRoutineEditor(routineWith(circuit()));

      await fireEvent.press(screen.getByRole('button', { name: "Collapse 'Circuit'" }));
      await act(() => router.back());

      await waitFor(() => expect(view.getPathname()).toBe('/routines'));
      expect(screen.queryByRole('header', { name: 'Discard changes?' })).not.toBeOnTheScreen();
    });
  });

  describe('rests', () => {
    it('shows "Rest 20 s" with its duration input', async () => {
      await renderRoutineEditor(routineWith(aRestStep().withId('rest').duration(20)));

      expect(screen.getByText('Rest 20 s')).toBeOnTheScreen();
      expect(screen.getByLabelText('Duration, Rest')).toHaveDisplayValue('0:20');
      await fireEvent.changeText(screen.getByLabelText('Duration, Rest'), '1:15');
      expect(screen.getByText('Rest 1 min 15 s')).toBeOnTheScreen();
    });

    it('keeps the rest when the domain rejects the typed duration', async () => {
      await renderRoutineEditor(routineWith(aRestStep().withId('rest').duration(20)));

      await fireEvent.changeText(screen.getByLabelText('Duration, Rest'), TOO_LARGE);

      expect(screen.getByText('Rest 20 s')).toBeOnTheScreen();
    });
  });

  describe('removing', () => {
    it('removes a leaf at once', async () => {
      await renderRoutineEditor(routineWith(aRestStep().withId('rest').duration(20)));

      await fireEvent.press(screen.getByRole('button', { name: "Remove 'Rest 20 s'" }));

      expect(screen.queryByTestId('node-row-rest')).not.toBeOnTheScreen();
    });

    it('asks before removing a block with children; Cancel keeps it, Remove removes it all', async () => {
      await renderRoutineEditor(routineWith(circuit()));

      await fireEvent.press(screen.getByRole('button', { name: "Remove 'Circuit'" }));
      expect(
        await screen.findByRole('header', { name: 'Remove block and its 2 items?' }),
      ).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.getByTestId('node-row-circuit')).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole('button', { name: "Remove 'Circuit'" }));
      await fireEvent.press(await screen.findByRole('button', { name: 'Remove' }));

      expect(screen.queryByTestId('node-row-circuit')).not.toBeOnTheScreen();
      expect(screen.queryByTestId('node-row-pushups')).not.toBeOnTheScreen();
    });
  });

  describe('a large routine (100+ nodes)', () => {
    /**
     * Named budget for rendering the large fixture in Jest (not a device measurement); enforced as
     * the test's timeout, so no wall clock is read in the test.
     */
    const RENDER_BUDGET_MS = 5000;
    const LARGE_BLOCKS = 25;

    const largeRoutine = (): Routine =>
      routineWith(
        ...Array.from({ length: LARGE_BLOCKS }, (_unused, index) =>
          aBlock()
            .withId(`block-${index}`)
            .label(`Block ${index + 1}`)
            .with(
              anExerciseStep().withId(`step-${index}`).forExercise(PUSHUPS.item.id),
              aRestStep().withId(`rest-${index}`),
              aRestStep().withId(`rest-b-${index}`),
            ),
        ),
      );

    it(
      'renders within the budget and mounts only a window of rows (virtualised)',
      async () => {
        await renderRoutineEditor(largeRoutine());

        const mounted = screen.queryAllByTestId(/^node-row-/).length;
        expect(mounted).toBeGreaterThan(0);
        expect(mounted).toBeLessThanOrEqual(MAX_MOUNTED_EDITOR_ROWS);
      },
      RENDER_BUDGET_MS,
    );
  });
});
