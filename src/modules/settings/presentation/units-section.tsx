import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import type { WeightUnit } from '@shared/domain/weight';
import {
  BodyText,
  ErrorState,
  LoadingState,
  SegmentedControl,
  Subheading,
  useTheme,
  type SegmentedOption,
} from '@shared/ui';

import { useDependency } from '@core/presentation';

import type { DistanceSystem, UnitPreferences } from '../domain/unit-preferences';
import { SetUnitPreferencesToken } from '../application/set-unit-preferences';

import { useUnitPreferences } from './use-unit-preferences';

const WEIGHT_OPTIONS: readonly SegmentedOption<WeightUnit>[] = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
];

const DISTANCE_OPTIONS: readonly SegmentedOption<DistanceSystem>[] = [
  { value: 'metric', label: 'Metric (m, km)' },
  { value: 'imperial', label: 'Imperial (mi)' },
];

const LOAD_FAILED_MESSAGE = 'Your settings could not be read on this phone. Try again.';
const SAVE_FAILED_MESSAGE = 'Could not save the units. Try again.';

function UnitChoices({
  units,
  onChange,
}: {
  readonly units: UnitPreferences;
  readonly onChange: (next: UnitPreferences) => void;
}): ReactElement {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.small }}>
      <BodyText>Weight</BodyText>
      <SegmentedControl<WeightUnit>
        label="Weight unit"
        options={WEIGHT_OPTIONS}
        value={units.weight}
        onChange={(weight) => onChange({ ...units, weight })}
      />
      <BodyText>Distance</BodyText>
      <SegmentedControl<DistanceSystem>
        label="Distance unit"
        options={DISTANCE_OPTIONS}
        value={units.distance}
        onChange={(distance) => onChange({ ...units, distance })}
      />
    </View>
  );
}

/**
 * Settings → Units (S2-14, D5): kg or lb, metric or imperial distances. Stored through
 * `SetUnitPreferences`; weights and distances everywhere are shown and entered in these units, and
 * stored data never changes.
 */
export function UnitsSection(): ReactElement {
  const { state, reload } = useUnitPreferences();
  const setUnitPreferences = useDependency(SetUnitPreferencesToken);
  const [saveFailed, setSaveFailed] = useState(false);
  const { spacing } = useTheme();

  const choose = async (next: UnitPreferences) => {
    const outcome = await setUnitPreferences(next);
    setSaveFailed(!outcome.ok);
    if (outcome.ok) reload();
  };

  return (
    <View style={{ gap: spacing.small }}>
      <Subheading>Units</Subheading>
      {state.status === 'loading' ? <LoadingState label="Loading units" /> : null}
      {state.status === 'failed' ? (
        <ErrorState title="Could not load units" message={LOAD_FAILED_MESSAGE} onRetry={reload} />
      ) : null}
      {state.status === 'loaded' ? (
        <UnitChoices units={state.value} onChange={(next) => void choose(next)} />
      ) : null}
      {saveFailed ? <BodyText>{SAVE_FAILED_MESSAGE}</BodyText> : null}
    </View>
  );
}
