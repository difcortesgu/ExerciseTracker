import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';

import type { UnitPreferences } from '@modules/settings';
import { BodyText, Button, Subheading, useTheme } from '@shared/ui';

import type { QuickExerciseEntry } from '../application/quick/quick-workout-session';

import { setDetail } from './player-texts';

export interface QuickExerciseCardProps {
  readonly entry: QuickExerciseEntry;
  readonly units: UnitPreferences;
  readonly onAddSet: () => void;
  readonly onEditSet: (stepIndex: number) => void;
}

/** One exercise of the quick workout with its sets (tap to correct) and "Add set" (S4-18). */
export function QuickExerciseCard({
  entry,
  units,
  onAddSet,
  onEditSet,
}: QuickExerciseCardProps): ReactElement {
  const { colors, spacing, shape, interaction } = useTheme();
  const { name } = entry.exercise;
  return (
    <View
      style={{
        gap: spacing.small,
        padding: spacing.medium,
        borderRadius: shape.cornerRadius,
        borderWidth: shape.borderWidth,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <Subheading>{name}</Subheading>
      {entry.sets.map((log) => (
        <Pressable
          key={log.origin.stepIndex}
          accessibilityRole="button"
          accessibilityLabel={`Edit set ${log.origin.setNumber} of ${name}`}
          onPress={() => onEditSet(log.origin.stepIndex)}
          style={{ minHeight: interaction.minTouchTargetSize, justifyContent: 'center' }}
        >
          <BodyText>{`Set ${log.origin.setNumber} · ${setDetail({ log }, units)}`}</BodyText>
        </Pressable>
      ))}
      <Button
        label="Add set"
        variant="secondary"
        accessibilityLabel={`Add set to ${name}`}
        onPress={onAddSet}
      />
    </View>
  );
}
