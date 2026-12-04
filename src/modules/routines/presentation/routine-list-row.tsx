import { memo, type ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@shared/ui';

import type { RoutineListItem, RoutineListStatus } from '../application/routine-dtos';

import {
  exerciseCountText,
  listTotalText,
  problemCountText,
  routineDisplayName,
} from './routine-texts';

export const MORE_LABEL = 'More';

/** "Ready · about 8 min" or "Draft · 3 problems" (S2-16). */
export function listStatusText(readiness: RoutineListStatus): string {
  return readiness.status === 'ready'
    ? `Ready · ${listTotalText(readiness.estimate)}`
    : `Draft · ${problemCountText(readiness.problemCount)}`;
}

export interface RoutineListRowProps {
  readonly item: RoutineListItem;
  readonly onOpen: (item: RoutineListItem) => void;
  readonly onMore: (item: RoutineListItem) => void;
}

/** One routine in the list (S2-16): name, status, number of exercises and its "More" actions. */
export const RoutineListRow = memo(function RoutineListRow({
  item,
  onOpen,
  onMore,
}: RoutineListRowProps): ReactElement {
  const { colors, spacing, typography, interaction } = useTheme();
  const name = routineDisplayName(item.name);
  const status = listStatusText(item.readiness);
  const count = exerciseCountText(item.exerciseCount);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.small,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <Pressable
        testID="routine-row"
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${status}, ${count}`}
        onPress={() => onOpen(item)}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: interaction.minTouchTargetSize,
          paddingVertical: spacing.small,
          gap: spacing.small / 2,
          opacity: pressed ? interaction.pressedOpacity : 1,
        })}
      >
        <Text
          style={{
            color: colors.text,
            fontSize: typography.bodySize,
            fontWeight: typography.strongWeight,
          }}
        >
          {name}
        </Text>
        <Text
          style={{
            color: item.readiness.status === 'ready' ? colors.text : colors.danger,
            fontSize: typography.captionSize,
          }}
        >
          {status}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: typography.captionSize }}>{count}</Text>
      </Pressable>
      <View accessible={false}>
        <MoreButton name={name} onPress={() => onMore(item)} />
      </View>
    </View>
  );
});

function MoreButton({
  name,
  onPress,
}: {
  readonly name: string;
  readonly onPress: () => void;
}): ReactElement {
  const { colors, typography, interaction } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`More actions for '${name}'`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: interaction.minTouchTargetSize,
        minWidth: interaction.minTouchTargetSize,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: pressed ? interaction.pressedOpacity : 1,
      })}
    >
      <Text
        style={{
          color: colors.accent,
          fontSize: typography.bodySize,
          fontWeight: typography.strongWeight,
        }}
      >
        {MORE_LABEL}
      </Text>
    </Pressable>
  );
}
