import type { ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from './theme/use-theme';

export interface SegmentedOption<Value extends string> {
  readonly value: Value;
  /** Shown on the option. */
  readonly label: string;
  /** Read by screen readers when the visible label is not enough (e.g. "Timed mode, Pushups"). */
  readonly accessibilityLabel?: string;
}

export interface SegmentedControlProps<Value extends string> {
  /** Names the group for screen readers (e.g. "Weight unit"). */
  readonly label: string;
  readonly options: readonly SegmentedOption<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
}

interface OptionProps {
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}

function Option({ label, accessibilityLabel, selected, onPress }: OptionProps): ReactElement {
  const { colors, spacing, typography, interaction, shape } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        minHeight: interaction.minTouchTargetSize,
        minWidth: interaction.minTouchTargetSize,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: spacing.medium,
        borderRadius: shape.cornerRadius,
        borderWidth: shape.borderWidth,
        borderColor: selected ? colors.accent : colors.border,
        backgroundColor: selected ? colors.accent : 'transparent',
        opacity: pressed ? interaction.pressedOpacity : 1,
      })}
    >
      <Text
        style={{
          color: selected ? colors.background : colors.text,
          fontSize: typography.bodySize,
          fontWeight: selected ? typography.strongWeight : undefined,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * One choice out of a few (units, timed / reps), announced as a radio group. The chosen option is
 * filled, so the state is visible at a glance and not by colour alone; every option is a large
 * touch target.
 */
export function SegmentedControl<Value extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<Value>): ReactElement {
  const { spacing } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small }}
    >
      {options.map((option) => (
        <Option
          key={option.value}
          label={option.label}
          accessibilityLabel={option.accessibilityLabel ?? option.label}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}
