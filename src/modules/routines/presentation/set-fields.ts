import type { TrackedMetric } from '@shared/domain/tracked-metric';

import type { ExerciseMode, SetTarget } from '../domain/routine';

/** A target field of a set row; `workDuration` is the timed mode's required duration. */
export type SetField = 'workDuration' | 'reps' | 'duration' | 'weight' | 'distance';

export interface SetFieldView {
  readonly field: SetField;
  /** `false`: shown only because a target is already set (A12, "Not tracked by this exercise"). */
  readonly tracked: boolean;
}

interface OptionalField {
  readonly field: Exclude<SetField, 'workDuration'>;
  /** Metric that offers the field (Sprint 2 conventions: time → duration target). */
  readonly metric: TrackedMetric;
  readonly isSet: (target: SetTarget) => boolean;
  /** The mode in which this field is the always-present one instead. */
  readonly primaryIn: ExerciseMode | null;
}

/** Display order of the optional targets after the mode's primary field. */
const OPTIONAL_FIELDS: readonly OptionalField[] = [
  {
    field: 'reps',
    metric: 'reps',
    isSet: (target) => target.reps !== undefined,
    primaryIn: 'reps',
  },
  {
    field: 'duration',
    metric: 'time',
    isSet: (target) => target.duration !== undefined,
    primaryIn: 'timed',
  },
  {
    field: 'weight',
    metric: 'weight',
    isSet: (target) => target.weight !== undefined,
    primaryIn: null,
  },
  {
    field: 'distance',
    metric: 'distance',
    isSet: (target) => target.distance !== undefined,
    primaryIn: null,
  },
];

const PRIMARY_FIELD: Readonly<Record<ExerciseMode, SetField>> = {
  timed: 'workDuration',
  reps: 'reps',
};

/**
 * The fields a set row offers (S2-20): the mode's own field always (timed → work duration, reps →
 * reps), then a field per other tracked metric, and any target already set for a metric the
 * exercise no longer tracks (A12: never hidden, never deleted). Validation stays in the domain.
 */
export function setFields(
  mode: ExerciseMode,
  trackedMetrics: readonly TrackedMetric[],
  target: SetTarget,
): readonly SetFieldView[] {
  const optional = OPTIONAL_FIELDS.filter((option) => option.primaryIn !== mode).flatMap(
    (option): SetFieldView[] => {
      const tracked = trackedMetrics.includes(option.metric);
      return tracked || option.isSet(target) ? [{ field: option.field, tracked }] : [];
    },
  );
  return [{ field: PRIMARY_FIELD[mode], tracked: true }, ...optional];
}
