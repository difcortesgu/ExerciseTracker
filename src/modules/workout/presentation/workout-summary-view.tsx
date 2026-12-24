import type { ReactElement } from 'react';
import { ScrollView, Text, View } from 'react-native';

import type { SessionId } from '@shared/domain/ids';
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

/** How saving the workout to the history is going (S4-20) and what to tell about it. */
export type SummarySave =
  | { readonly status: 'saving' | 'failed'; readonly text: string }
  | { readonly status: 'saved'; readonly text: string; readonly sessionId: SessionId };

export interface WorkoutSummaryViewProps {
  readonly routineName: string;
  /** "Completed" or "Ended early". */
  readonly outcome: string;
  readonly totals: readonly SummaryTotal[];
  readonly sets: readonly SummarySet[];
  readonly save: SummarySave;
  /** Saves again after a failure. */
  readonly onRetry: () => void;
  /** Opens the saved session, where sets are corrected or deleted (`UpdateSetLog`). */
  readonly onViewHistory: (sessionId: SessionId) => void;
  readonly onDone: () => void;
}

/** The summary rows (S3-20) with plain view props: totals, set rows, how saving went (Retry, View in History) and Done. */
export function WorkoutSummaryView({
  routineName,
  outcome,
  totals,
  sets,
  save,
  onRetry,
  onViewHistory,
  onDone,
}: WorkoutSummaryViewProps): ReactElement {
  const { colors, spacing, shape, typography } = useTheme();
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
          <View
            key={set.key}
            accessible
            accessibilityLabel={`${set.title}: ${set.detail}`}
            style={{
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
          </View>
        ))}
        <BodyText tone="textMuted">{save.text}</BodyText>
        {save.status === 'failed' ? (
          <Button label="Retry" variant="secondary" onPress={onRetry} />
        ) : null}
      </ScrollView>
      {save.status === 'saved' ? (
        <Button
          label="View in History"
          variant="secondary"
          onPress={() => onViewHistory(save.sessionId)}
        />
      ) : null}
      <Button label="Done" onPress={onDone} />
    </View>
  );
}
