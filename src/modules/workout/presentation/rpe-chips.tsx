import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { Chip, useTheme } from '@shared/ui';

import { RPE_MAX, RPE_MIN, RPE_STEP } from '../domain/workout-constants';

/** Quick chips start here; lower values sit behind "Lower" (Q10). */
const QUICK_RPE_MIN = 6;
const LOWER_LABEL = 'Lower';

export interface RpeChipsProps {
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
}

/** Every scale point from `from` up to (excluding) `below`, in `RPE_STEP`s. */
function scale(from: number, below: number): readonly number[] {
  const count = Math.round((below - from) / RPE_STEP);
  return Array.from({ length: count }, (_, index) => from + index * RPE_STEP);
}

/**
 * Optional RPE entry as a row of chips (S3-19, Q10): 6–10 in half steps plus "Lower" for 1–5.5.
 * Tapping the chosen chip clears it; RPE is never prefilled.
 */
export function RpeChips({ value, onChange }: RpeChipsProps): ReactElement {
  const { spacing } = useTheme();
  const [lowerOpen, setLowerOpen] = useState(false);
  const showLower = lowerOpen || (value !== null && value < QUICK_RPE_MIN);
  const choices = [
    ...(showLower ? scale(RPE_MIN, QUICK_RPE_MIN) : []),
    ...scale(QUICK_RPE_MIN, RPE_MAX + RPE_STEP),
  ];

  return (
    <View
      accessibilityLabel="RPE"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small }}
    >
      {choices.map((choice) => (
        <Chip
          key={choice}
          label={String(choice)}
          selected={value === choice}
          onPress={() => onChange(value === choice ? null : choice)}
        />
      ))}
      {showLower ? null : (
        <Chip label={LOWER_LABEL} selected={false} onPress={() => setLowerOpen(true)} />
      )}
    </View>
  );
}
