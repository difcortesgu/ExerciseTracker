/**
 * Proves that the Sprint 2 drag-and-drop stack (ADR-005 §T8) renders in Jest without a native
 * runtime, so routine-editor tests can render the real reorderable list: rows are found by their
 * accessibility labels and the Move up / Move down buttons inside a row stay pressable. The drag
 * gesture itself is verified on the phone (S2-19, (device)); Jest drives drops through the editor
 * view model's drop handler instead. The list wants a mutable array (`data={[...rows]}`).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import ReorderableList, { useReorderableDrag } from 'react-native-reorderable-list';

interface Row {
  readonly id: string;
  readonly label: string;
}

const ROWS: readonly Row[] = [
  { id: 'a', label: 'Pushups' },
  { id: 'b', label: 'Rest 20 s' },
];

function RowView({ row, onMoveUp }: { row: Row; onMoveUp: (id: string) => void }) {
  const drag = useReorderableDrag();
  return (
    <>
      <Pressable accessibilityLabel={`Reorder '${row.label}'`} onLongPress={drag}>
        <Text>{row.label}</Text>
      </Pressable>
      <Pressable accessibilityLabel={`Move up '${row.label}'`} onPress={() => onMoveUp(row.id)}>
        <Text>Move up</Text>
      </Pressable>
    </>
  );
}

describe('Sprint 2 drag-and-drop packages in Jest', () => {
  it('renders a reorderable list whose rows and drag handles are found by accessibility label', async () => {
    await render(
      <GestureHandlerRootView>
        <ReorderableList
          data={[...ROWS]}
          keyExtractor={(row) => row.id}
          renderItem={({ item }) => <RowView row={item} onMoveUp={() => undefined} />}
          onReorder={() => undefined}
        />
      </GestureHandlerRootView>,
    );

    expect(screen.getByLabelText("Reorder 'Pushups'")).toBeOnTheScreen();
    expect(screen.getByLabelText("Reorder 'Rest 20 s'")).toBeOnTheScreen();
  });

  it('keeps the button fallback inside a row pressable', async () => {
    const moved: string[] = [];
    await render(
      <GestureHandlerRootView>
        <ReorderableList
          data={[...ROWS]}
          keyExtractor={(row) => row.id}
          renderItem={({ item }) => <RowView row={item} onMoveUp={(id) => moved.push(id)} />}
          onReorder={() => undefined}
        />
      </GestureHandlerRootView>,
    );

    fireEvent.press(screen.getByLabelText("Move up 'Rest 20 s'"));

    expect(moved).toEqual(['b']);
  });
});
