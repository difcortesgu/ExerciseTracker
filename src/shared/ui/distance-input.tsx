import type { ReactElement } from 'react';
import { View } from 'react-native';

import { DecimalField } from './decimal-field';
import { SegmentedControl } from './segmented-control';
import { useTheme } from './theme/use-theme';

export interface DistanceInputProps<Unit extends string> {
  /** e.g. "Distance, set 1"; the shown unit is added to the accessibility name. */
  readonly label: string;
  /** The units the user may type in (S2-14: metric m / km, imperial mi). */
  readonly units: readonly Unit[];
  /** The unit the value is shown and typed in. */
  readonly unit: Unit;
  /** In `unit`; `null` = no target. */
  readonly value: number | null;
  /** The typed number and the unit it is in; the caller converts to the canonical `Distance`. */
  readonly onChange: (value: number | null, unit: Unit) => void;
  readonly error?: string;
}

/**
 * Distance field (S2-15, S2-14, A6): a decimal in the shown unit, with a choice of input units when
 * the preference offers several (metric: m / km).
 */
export function DistanceInput<Unit extends string>({
  label,
  units,
  unit,
  value,
  onChange,
  error,
}: DistanceInputProps<Unit>): ReactElement {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.small }}>
      <DecimalField
        label={label}
        unit={unit}
        value={value}
        onChange={(next) => onChange(next, unit)}
        {...(error === undefined ? {} : { error })}
      />
      {units.length > 1 ? (
        <SegmentedControl<Unit>
          label={`Unit, ${label}`}
          options={units.map((choice) => ({
            value: choice,
            label: choice,
            accessibilityLabel: `${choice}, ${label}`,
          }))}
          value={unit}
          onChange={(choice) => onChange(value, choice)}
        />
      ) : null}
    </View>
  );
}
