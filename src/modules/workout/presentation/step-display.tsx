import type { ReactElement } from 'react';
import { Text, View } from 'react-native';

import { BodyText, Heading, ProgressBar, useTheme } from '@shared/ui';

/** Larger than the screen heading: the remaining time is the biggest thing on the player (S3-17). */
const CLOCK_FONT_SIZE = 88;
const CLOCK_SEPARATOR = ' · ';

export type StepDisplayKind = 'work' | 'rest' | 'countdown';

export interface StepDisplayProps {
  readonly kind: StepDisplayKind;
  /** Exercise name, "Rest" or "Get ready". */
  readonly title: string;
  /** The time already formatted (`m:ss`) and what it means ("remaining" / "elapsed"). */
  readonly clock: { readonly text: string; readonly caption: string };
  /** "Set 2/4", "Round 2/3", "Step 7 of 11": shown in one line. */
  readonly counters: readonly string[];
  /** Targets of a rep-based step ("12 reps", "60 kg"); empty for timed steps. */
  readonly targets: readonly string[];
  /** "Next: Squats · 12 reps" or "Last step". */
  readonly nextText: string;
  readonly progress: { readonly value: number; readonly max: number; readonly label: string };
  readonly paused: boolean;
}

/**
 * What the player shows for the current step (S3-17, S3-18): big time, step name, counters,
 * targets, "Next" line, progress and a prominent "Paused" banner. Plain view props only: all
 * values come from the view model, which gets them from the session snapshot.
 * A rest has its own surface and border plus the word "Rest", never colour alone.
 */
export function StepDisplay({
  kind,
  title,
  clock,
  counters,
  targets,
  nextText,
  progress,
  paused,
}: StepDisplayProps): ReactElement {
  const { colors, spacing, shape, typography } = useTheme();
  const isRest = kind === 'rest';

  return (
    <View
      accessibilityLabel={isRest ? 'Rest step' : undefined}
      style={{
        gap: spacing.medium,
        padding: spacing.medium,
        borderRadius: shape.cornerRadius,
        borderWidth: shape.borderWidth,
        borderColor: isRest ? colors.accent : colors.border,
        backgroundColor: isRest ? colors.surface : colors.background,
      }}
    >
      {paused ? (
        <View accessible accessibilityRole="alert" accessibilityLabel="Paused">
          <Text
            style={{
              color: colors.danger,
              fontSize: typography.subheadingSize,
              fontWeight: typography.strongWeight,
            }}
          >
            Paused
          </Text>
        </View>
      ) : null}
      <Heading>{title}</Heading>
      <View accessible accessibilityLabel={`${clock.text} ${clock.caption}`}>
        <Text
          style={{
            color: colors.text,
            fontSize: CLOCK_FONT_SIZE,
            fontWeight: typography.strongWeight,
            fontVariant: ['tabular-nums'],
          }}
        >
          {clock.text}
        </Text>
      </View>
      {targets.length === 0 ? null : <BodyText>{targets.join(CLOCK_SEPARATOR)}</BodyText>}
      <BodyText tone="textMuted">{counters.join(CLOCK_SEPARATOR)}</BodyText>
      <ProgressBar label={progress.label} value={progress.value} max={progress.max} />
      <BodyText>{nextText}</BodyText>
    </View>
  );
}
