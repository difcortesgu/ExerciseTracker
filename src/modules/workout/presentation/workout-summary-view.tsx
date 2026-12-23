import type { ReactElement } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BodyText, Button, Heading, Subheading, useTheme } from '@shared/ui';

export interface SummaryTotal {
  readonly label: string;
  readonly value: string;
}

export interface SummarySet {
  readonly key: string;
  /** "Squats, set 1/3". */
  readonly title: string;
  /** "12 reps · 60 kg · RPE 8" or "Skipped". */
  readonly detail: string;
  readonly skipped: boolean;
}

export interface WorkoutSummaryViewProps {
  readonly routineName: string;
  /** "Completed" or "Ended early". */
  readonly outcome: string;
  readonly totals: readonly SummaryTotal[];
  readonly sets: readonly SummarySet[];
  /** "Workouts are saved to your history from the next update". */
  readonly note: string;
  readonly onEditSet: (key: string) => void;
  readonly onDone: () => void;
}

/** The summary rows (S3-20) with plain view props: totals, tappable set rows, note and Done. */
export function WorkoutSummaryView({
  routineName,
  outcome,
  totals,
  sets,
  note,
  onEditSet,
  onDone,
}: WorkoutSummaryViewProps): ReactElement {
  const { colors, spacing, shape, interaction, typography } = useTheme();
  return (
    <View style={{ flex: 1, gap: spacing.medium }}>
      <Heading>{routineName}</Heading>
      <Subheading>{outcome}</Subheading>
      <ScrollView contentContainerStyle={{ gap: spacing.small }}>
        {totals.map(({ label, value }) => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${label} ${value}`}
            style={{ flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <BodyText tone="textMuted">{label}</BodyText>
            <BodyText>{value}</BodyText>
          </View>
        ))}
        <Subheading>Sets</Subheading>
        {sets.length === 0 ? <BodyText>No sets were logged.</BodyText> : null}
        {sets.map((set) => (
          <Pressable
            key={set.key}
            accessibilityRole="button"
            accessibilityLabel={`${set.title}: ${set.detail}`}
            onPress={() => onEditSet(set.key)}
            style={{
              minHeight: interaction.minTouchTargetSize,
              justifyContent: 'center',
              padding: spacing.small,
              borderRadius: shape.cornerRadius,
              borderWidth: shape.borderWidth,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            }}
          >
            <Text style={{ color: colors.text, fontSize: typography.bodySize }}>{set.title}</Text>
            <Text
              style={{
                color: set.skipped ? colors.danger : colors.textMuted,
                fontSize: typography.captionSize,
              }}
            >
              {set.detail}
            </Text>
          </Pressable>
        ))}
        <BodyText tone="textMuted">{note}</BodyText>
      </ScrollView>
      <Button label="Done" onPress={onDone} />
    </View>
  );
}
