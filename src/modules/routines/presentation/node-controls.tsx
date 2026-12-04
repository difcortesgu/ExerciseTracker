import { useRef, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useReorderableDrag } from 'react-native-reorderable-list';

import { Button, useTheme } from '@shared/ui';

import type { LocatedNode } from '../domain/routine-iterator';

import { useEditorRowContext } from './routine-editor-context';

const DRAG_HANDLE_SYMBOL = '≡';
const DRAG_HINT = 'Long-press and drag to move. Or use Move up, Move down or Move to….';

/**
 * Drag handle of a row (S2-19, ADR-005 §10): long-press starts the drag; pressing an expanded
 * block's handle collapses it first, so it moves with its children as one row. The gesture only
 * reorders rows; where the node lands is decided by `resolveDrop` + the domain `moveNode`.
 */
export function DragHandle({
  located,
  name,
}: {
  readonly located: LocatedNode;
  readonly name: string;
}): ReactElement {
  const drag = useReorderableDrag();
  const { prepareDrag, cancelDrag } = useEditorRowContext();
  const { colors, typography, interaction } = useTheme();
  const dragging = useRef(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Reorder '${name}'`}
      accessibilityHint={DRAG_HINT}
      onPressIn={() => {
        dragging.current = false;
        prepareDrag(located);
      }}
      onLongPress={() => {
        dragging.current = true;
        drag();
      }}
      onPressOut={() => {
        if (!dragging.current) cancelDrag();
      }}
      style={{
        minHeight: interaction.minTouchTargetSize,
        minWidth: interaction.minTouchTargetSize,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Text style={{ color: colors.textMuted, fontSize: typography.headingSize }}>
        {DRAG_HANDLE_SYMBOL}
      </Text>
    </Pressable>
  );
}

/** Move up / Move down / Move to… / Remove: the accessible fallback, always on every row (Q4). */
export function NodeActions({
  located,
  name,
}: {
  readonly located: LocatedNode;
  readonly name: string;
}): ReactElement {
  const { tree, openMoveTo, requestRemove } = useEditorRowContext();
  const { spacing } = useTheme();
  const { node, index, siblingCount } = located;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small }}>
      <Button
        label="Up"
        accessibilityLabel={`Move up '${name}'`}
        variant="secondary"
        disabled={index === 0}
        onPress={() => tree.moveUp(node.id)}
      />
      <Button
        label="Down"
        accessibilityLabel={`Move down '${name}'`}
        variant="secondary"
        disabled={index === siblingCount - 1}
        onPress={() => tree.moveDown(node.id)}
      />
      <Button
        label="Move to…"
        accessibilityLabel={`Move to… '${name}'`}
        variant="secondary"
        onPress={() => openMoveTo(located)}
      />
      <Button
        label="Remove"
        accessibilityLabel={`Remove '${name}'`}
        variant="secondary"
        onPress={() => requestRemove(located)}
      />
    </View>
  );
}
