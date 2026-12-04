import '@test/support/routine-animation-harness';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import { aBlock, anExerciseStep, aRestStep, aRoutine } from '@test/builders/routine.builder';
import { PUSHUPS, renderRoutineEditor } from '@test/support/routine-app-harness';

import type { ReorderableListReorderEvent } from 'react-native-reorderable-list';

import type { Routine } from '../domain/routine';

/**
 * The drag gesture cannot run in Jest (S2-19 device checks), so the library's list is wrapped: it
 * renders as usual, and its `onReorder` — what the library calls when a drag is released — is
 * captured on each render so the test can call it with (from, to).
 */
let mockReleaseDrag: ((event: ReorderableListReorderEvent) => void) | null = null;

jest.mock('react-native-reorderable-list', () => {
  const actual = jest.requireActual<typeof import('react-native-reorderable-list')>(
    'react-native-reorderable-list',
  );
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const Wrapped = (props: Parameters<typeof actual.default>[0]) => {
    mockReleaseDrag = props.onReorder;
    return createElement(actual.default, props);
  };
  return { ...actual, __esModule: true, default: Wrapped };
});

const drop = (from: number, to: number) =>
  act(() => {
    if (mockReleaseDrag === null) throw new Error('The reorderable list has not rendered');
    mockReleaseDrag({ from, to });
  });

/**
 * ```
 * pushups · rest · Circuit (squats, Inner (lunges)) · cooldown
 * ```
 */
const routine = (): Routine =>
  aRoutine()
    .withId('moves')
    .named('Moves')
    .with(
      anExerciseStep().withId('pushups').forExercise(PUSHUPS.item.id),
      aRestStep().withId('rest').duration(20),
      aBlock()
        .withId('circuit')
        .label('Circuit')
        .with(
          aRestStep().withId('squats-rest').duration(30),
          aBlock()
            .withId('inner')
            .label('Inner')
            .with(aRestStep().withId('lunges-rest').duration(40)),
        ),
      aRestStep().withId('cooldown').duration(60),
    )
    .build();

/** Top-level row order, read from the rendered rows. */
const nodeRowIds = (): readonly string[] =>
  screen
    .queryAllByTestId(/^node-row-/)
    .map((row) => String(row.props.testID).replace('node-row-', ''));

describe('Reorder and move nodes: drag-and-drop plus buttons (S2-19)', () => {
  describe('buttons (accessible fallback)', () => {
    it('Move up / Move down swap a node with its neighbour', async () => {
      await renderRoutineEditor(routine());

      await fireEvent.press(screen.getByRole('button', { name: "Move up 'Rest 20 s'" }));
      expect(nodeRowIds().slice(0, 2)).toEqual(['rest', 'pushups']);

      await fireEvent.press(screen.getByRole('button', { name: "Move down 'Rest 20 s'" }));
      expect(nodeRowIds().slice(0, 2)).toEqual(['pushups', 'rest']);
    });

    it('disables Move up on a first child and Move down on a last child, announced as disabled', async () => {
      await renderRoutineEditor(routine());

      const pushups = screen.getByTestId('node-row-pushups');
      expect(within(pushups).getByRole('button', { name: "Move up 'Pushups'" })).toBeDisabled();
      expect(within(pushups).getByRole('button', { name: "Move down 'Pushups'" })).toBeEnabled();
      const inner = screen.getByTestId('node-row-inner');
      expect(within(inner).getByRole('button', { name: "Move down 'Inner'" })).toBeDisabled();
    });

    it('Move to… lists the top level and every block by path, except the node and its descendants', async () => {
      await renderRoutineEditor(routine());

      await fireEvent.press(screen.getByRole('button', { name: "Move to… 'Circuit'" }));
      const destinations = await screen.findByLabelText('Move destinations');
      expect(within(destinations).getByRole('button', { name: 'Top level' })).toBeOnTheScreen();
      expect(within(destinations).queryByRole('button', { name: 'Circuit' })).not.toBeOnTheScreen();
      expect(
        within(destinations).queryByRole('button', { name: 'Circuit › Inner' }),
      ).not.toBeOnTheScreen();
      await fireEvent.press(within(destinations).getByRole('button', { name: 'Cancel' }));

      await fireEvent.press(screen.getByRole('button', { name: "Move to… 'Pushups'" }));
      const forPushups = await screen.findByLabelText('Move destinations');
      expect(within(forPushups).getByRole('button', { name: 'Circuit' })).toBeOnTheScreen();
      expect(within(forPushups).getByRole('button', { name: 'Circuit › Inner' })).toBeOnTheScreen();
    });

    it('Move to… a block puts the node at its end and keeps it in focus', async () => {
      await renderRoutineEditor(routine());

      await fireEvent.press(screen.getByRole('button', { name: "Move to… 'Pushups'" }));
      const destinations = await screen.findByLabelText('Move destinations');
      await fireEvent.press(within(destinations).getByRole('button', { name: 'Circuit › Inner' }));

      expect(nodeRowIds()).toEqual([
        'rest',
        'circuit',
        'squats-rest',
        'inner',
        'lunges-rest',
        'pushups',
        'cooldown',
      ]);
      expect(screen.getByTestId('node-row-pushups')).toBeSelected();
    });

    it('a moved node stays highlighted (in focus) after Move up', async () => {
      await renderRoutineEditor(routine());

      await fireEvent.press(screen.getByRole('button', { name: "Move up 'Rest 20 s'" }));

      expect(screen.getByTestId('node-row-rest')).toBeSelected();
      expect(screen.getByTestId('node-row-pushups')).not.toBeSelected();
    });
  });

  describe('drag-and-drop (the gesture itself is a device check)', () => {
    it('every row has a drag handle named "Reorder …" with a hint, next to the Move buttons', async () => {
      await renderRoutineEditor(routine());

      const handle = screen.getByRole('button', { name: "Reorder 'Pushups'" });
      expect(handle.props.accessibilityHint).toMatch(/Move up, Move down or Move to/);
      expect(screen.getByRole('button', { name: "Move up 'Pushups'" })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: "Reorder 'Circuit'" })).toBeOnTheScreen();
    });

    it('a drop reorders through the domain like Move up (rest dropped at the top)', async () => {
      await renderRoutineEditor(routine());

      await drop(1, 0);

      expect(nodeRowIds().slice(0, 2)).toEqual(['rest', 'pushups']);
      expect(screen.getByTestId('node-row-rest')).toBeSelected();
    });

    it('a rejected drop changes nothing and the rows return to their places', async () => {
      await renderRoutineEditor(routine());
      const before = nodeRowIds();
      const circuitRow = before.indexOf('circuit');

      // The expanded Circuit dropped right below its own first child.
      await drop(circuitRow, circuitRow + 1);

      expect(nodeRowIds()).toEqual(before);
    });

    it('pressing an expanded block’s handle collapses it so it moves as one row; letting go restores it', async () => {
      await renderRoutineEditor(routine());
      const handle = screen.getByRole('button', { name: "Reorder 'Circuit'" });

      await fireEvent(handle, 'pressIn');
      expect(screen.queryByTestId('node-row-squats-rest')).not.toBeOnTheScreen();

      await fireEvent(handle, 'pressOut');
      expect(screen.getByTestId('node-row-squats-rest')).toBeOnTheScreen();
    });

    it('once the drag has started, the press ending keeps the block collapsed until the drop', async () => {
      await renderRoutineEditor(routine());
      const handle = screen.getByRole('button', { name: "Reorder 'Circuit'" });

      await fireEvent(handle, 'pressIn');
      await fireEvent(handle, 'longPress');
      await fireEvent(handle, 'pressOut');

      expect(screen.queryByTestId('node-row-squats-rest')).not.toBeOnTheScreen();
    });

    it('after a drag of a collapsed-on-grab block, the block is expanded again', async () => {
      await renderRoutineEditor(routine());
      const handle = screen.getByRole('button', { name: "Reorder 'Circuit'" });

      await fireEvent(handle, 'pressIn');
      await fireEvent(handle, 'longPress');
      // Rows while dragging: pushups, rest, circuit (collapsed), cooldown, end of top level.
      await drop(2, 0);

      expect(nodeRowIds()).toEqual([
        'circuit',
        'squats-rest',
        'inner',
        'lunges-rest',
        'pushups',
        'rest',
        'cooldown',
      ]);
    });
  });
});
