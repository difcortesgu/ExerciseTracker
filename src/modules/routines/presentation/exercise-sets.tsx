import type { ReactElement } from 'react';
import { Text, View } from 'react-native';

import { distanceDisplayUnit, distanceInputUnits, type UnitPreferences } from '@modules/settings';
import { createDistance, distanceIn, type DistanceUnit } from '@shared/domain/distance';
import { durationFromSeconds, toSeconds, type Duration } from '@shared/domain/duration';
import type { TrackedMetric } from '@shared/domain/tracked-metric';
import type { Result } from '@shared/domain/result';
import { createWeight, weightIn } from '@shared/domain/weight';
import {
  Button,
  DistanceInput,
  DurationInput,
  WeightInput,
  WholeNumberInput,
  useTheme,
} from '@shared/ui';

import type { ExerciseSet, ExerciseStep, SetTarget } from '../domain/routine';

import { useEditorRowContext } from './routine-editor-context';
import { setFields, type SetField, type SetFieldView } from './set-fields';

const FIELD_LABELS: Readonly<Record<SetField, string>> = {
  workDuration: 'Work duration',
  reps: 'Reps',
  duration: 'Duration',
  weight: 'Weight',
  distance: 'Distance',
};

const UNTIL_DONE = 'until done';
const NOT_TRACKED_HINT = 'Not tracked by this exercise';
/** An empty "Rest after" means no rest after the set (the domain default). */
const NO_REST_SECONDS = 0;

/** The target with one field set to `value`, or without it when `value` is `undefined`. */
function withTarget<Key extends keyof SetTarget>(
  target: SetTarget,
  key: Key,
  value: SetTarget[Key] | undefined,
): SetTarget {
  const { [key]: _replaced, ...rest } = target;
  return value === undefined ? rest : { ...rest, [key]: value };
}

const secondsOf = (duration: Duration | undefined): number | null =>
  duration === undefined ? null : toSeconds(duration);

/**
 * An optional input as a value object: an empty input clears the target (`undefined`); a value the
 * factory rejects changes nothing (the shared inputs never emit one, S2-15).
 */
function withInput<T>(
  value: number | null,
  create: (value: number) => Result<T, unknown>,
  apply: (created: T | undefined) => void,
): void {
  if (value === null) return apply(undefined);
  const created = create(value);
  if (created.ok) apply(created.value);
}

interface TargetFieldProps {
  readonly view: SetFieldView;
  readonly label: string;
  readonly target: SetTarget;
  readonly units: UnitPreferences;
  readonly onTarget: (target: SetTarget) => void;
}

/** One target input of a set, in the preferred units (S2-14, S2-15). */
function TargetField({ view, label, target, units, onTarget }: TargetFieldProps): ReactElement {
  switch (view.field) {
    case 'workDuration':
    case 'duration':
      return (
        <DurationInput
          label={label}
          seconds={secondsOf(target.duration)}
          onChange={(seconds) =>
            withInput(seconds, durationFromSeconds, (duration) =>
              onTarget(withTarget(target, 'duration', duration)),
            )
          }
        />
      );
    case 'reps':
      return (
        <WholeNumberInput
          label={label}
          value={target.reps ?? null}
          placeholder={UNTIL_DONE}
          onChange={(reps) => onTarget(withTarget(target, 'reps', reps ?? undefined))}
        />
      );
    case 'weight':
      return (
        <WeightInput
          label={label}
          unit={units.weight}
          value={target.weight === undefined ? null : weightIn(target.weight, units.weight)}
          onChange={(value) =>
            withInput(
              value,
              (amount) => createWeight(amount, units.weight),
              (weight) => onTarget(withTarget(target, 'weight', weight)),
            )
          }
        />
      );
    case 'distance': {
      const inputUnits = distanceInputUnits(units.distance);
      const unit: DistanceUnit =
        target.distance === undefined
          ? (inputUnits[0] ?? 'm')
          : distanceDisplayUnit(target.distance, units.distance);
      return (
        <DistanceInput<DistanceUnit>
          label={label}
          units={inputUnits}
          unit={unit}
          value={target.distance === undefined ? null : distanceIn(target.distance, unit)}
          onChange={(value, chosen) =>
            withInput(
              value,
              (amount) => createDistance(amount, chosen),
              (distance) => onTarget(withTarget(target, 'distance', distance)),
            )
          }
        />
      );
    }
  }
}

interface SetRowProps {
  readonly step: ExerciseStep;
  readonly set: ExerciseSet;
  readonly setIndex: number;
  readonly exerciseName: string;
  readonly trackedMetrics: readonly TrackedMetric[];
}

function SetRow({ step, set, setIndex, exerciseName, trackedMetrics }: SetRowProps): ReactElement {
  const { tree, units } = useEditorRowContext();
  const { colors, spacing, typography } = useTheme();
  const number = setIndex + 1;
  const position = `set ${number}, ${exerciseName}`;
  const onTarget = (target: SetTarget) => tree.updateSet(step.id, setIndex, { target });
  return (
    <View
      testID={`set-${step.id}-${number}`}
      style={{ gap: spacing.small, paddingVertical: spacing.small }}
    >
      <Text
        style={{
          color: colors.text,
          fontSize: typography.bodySize,
          fontWeight: typography.strongWeight,
        }}
      >
        {`Set ${number}`}
      </Text>
      {setFields(step.mode, trackedMetrics, set.target).map((view) => (
        <View key={view.field} style={{ gap: spacing.small / 2 }}>
          <TargetField
            view={view}
            label={`${FIELD_LABELS[view.field]}, ${position}`}
            target={set.target}
            units={units}
            onTarget={onTarget}
          />
          {view.tracked ? null : (
            <Text style={{ color: colors.textMuted, fontSize: typography.captionSize }}>
              {NOT_TRACKED_HINT}
            </Text>
          )}
        </View>
      ))}
      <DurationInput
        label={`Rest after, ${position}`}
        seconds={toSeconds(set.restAfter)}
        emptyValue={NO_REST_SECONDS}
        onChange={(seconds) =>
          withInput(seconds, durationFromSeconds, (restAfter) => {
            if (restAfter !== undefined) tree.updateSet(step.id, setIndex, { restAfter });
          })
        }
      />
      <Button
        label="Remove set"
        accessibilityLabel={`Remove set ${number}, ${exerciseName}`}
        variant="secondary"
        disabled={step.sets.length === 1}
        onPress={() => tree.removeSet(step.id, setIndex)}
      />
    </View>
  );
}

/** The sets of an exercise step with their targets and rest after (S2-20). */
export function ExerciseSets({
  step,
  exerciseName,
  trackedMetrics,
}: {
  readonly step: ExerciseStep;
  readonly exerciseName: string;
  readonly trackedMetrics: readonly TrackedMetric[];
}): ReactElement {
  const { tree } = useEditorRowContext();
  return (
    <View>
      {step.sets.map((set, setIndex) => (
        <SetRow
          // Sets have no ids; their position is their identity within the step.
          key={setIndex}
          step={step}
          set={set}
          setIndex={setIndex}
          exerciseName={exerciseName}
          trackedMetrics={trackedMetrics}
        />
      ))}
      <Button
        label="Add set"
        accessibilityLabel={`Add set, ${exerciseName}`}
        variant="secondary"
        onPress={() => tree.addSet(step.id)}
      />
    </View>
  );
}
