import type { ReactElement } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge, useTheme } from '@shared/ui';

import type { SessionSummary } from '../application/history-dtos';

import {
  durationText,
  ENDED_EARLY,
  sessionDateText,
  sessionRowLabel,
  sessionTitle,
  setCountText,
} from './history-texts';

export interface SessionRowProps {
  readonly summary: SessionSummary;
  readonly onOpen: (summary: SessionSummary) => void;
}

/** One saved workout in the History list: a large tap target that opens the session. */
export function SessionRow({ summary, onOpen }: SessionRowProps): ReactElement {
  const { colors, spacing, typography, interaction } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sessionRowLabel(summary)}
      onPress={() => onOpen(summary)}
      style={({ pressed }) => ({
        minHeight: interaction.minTouchTargetSize,
        justifyContent: 'center',
        gap: spacing.small,
        paddingVertical: spacing.medium,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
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
        {sessionTitle(summary)}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.captionSize }}>
        {`${sessionDateText(summary.startedAt)} · ${durationText(summary)} · ${setCountText(summary)}`}
      </Text>
      {summary.endedEarly ? (
        <View>
          <Badge label={ENDED_EARLY} />
        </View>
      ) : null}
    </Pressable>
  );
}
