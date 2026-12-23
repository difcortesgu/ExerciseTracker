import { EMPTY_SET_LOG_VALUES, type LoggedField, type SetLog, type SetLogValues } from './set-log';
import type { WorkStep } from './timeline';

/**
 * Prefill of a set log as a **Chain of Responsibility** of **Strategies** (S3-10, Q1/Q2,
 * ADR-006 §T7): starting from empty values, each link fills only fields that are still `null`
 * and among `context.fields`, then passes the values on. Order = priority. RPE is never prefilled
 * (Q10).
 *
 * In this file:
 * - `TargetPrefill` (1. the set's targets: reps, weight, distance);
 * - `PreviousSetPrefill` (2. the latest completed log of the same `exerciseStepId` in this workout);
 * - `DEFAULT_PREFILL_CHAIN = [TargetPrefill, PreviousSetPrefill]`;
 * - `prefillSetLog(chain: readonly PrefillStrategy[], context: PrefillContext): SetLogValues`.
 * Sprint 4 extension point: `LastSessionPrefill` appended to the chain at the composition root,
 * reading the last session's sets that the application puts into `context` (one new optional
 * context field); the existing links do not change.
 */

export interface PrefillContext {
  readonly step: WorkStep;
  readonly fields: readonly LoggedField[];
  /** Logs of this workout so far, in completion order. */
  readonly earlierLogs: readonly SetLog[];
}

export interface PrefillStrategy {
  /** For diagnostics and tests, e.g. `TargetPrefill`. */
  readonly name: string;
  fill(values: SetLogValues, context: PrefillContext): SetLogValues;
}

type MeasuredField = Exclude<LoggedField, 'rpe'>;

/** The fields a prefill link may fill; RPE is never prefilled (Q10). */
const PREFILLED_FIELDS: readonly MeasuredField[] = Object.freeze(['reps', 'weight', 'distance']);

/** Fills each still-empty logged field with `source[field]` (when it has one). */
function fillEmpty(
  values: SetLogValues,
  context: PrefillContext,
  source: Partial<Pick<SetLogValues, MeasuredField>>,
): SetLogValues {
  return PREFILLED_FIELDS.reduce<SetLogValues>((filled, field) => {
    const candidate = source[field] ?? null;
    if (filled[field] !== null || candidate === null || !context.fields.includes(field)) {
      return filled;
    }
    return Object.freeze({ ...filled, [field]: candidate });
  }, values);
}

/** Link 1 (**Strategy**): the set's targets (reps, weight, distance). */
export const TargetPrefill: PrefillStrategy = Object.freeze({
  name: 'TargetPrefill',
  fill: (values: SetLogValues, context: PrefillContext): SetLogValues =>
    fillEmpty(values, context, context.step.target),
});

/** Link 2 (**Strategy**): the latest completed log of the same exercise step in this workout. */
export const PreviousSetPrefill: PrefillStrategy = Object.freeze({
  name: 'PreviousSetPrefill',
  fill: (values: SetLogValues, context: PrefillContext): SetLogValues => {
    const previous = context.earlierLogs.findLast(
      (log) =>
        log.status === 'completed' && log.origin.exerciseStepId === context.step.exerciseStepId,
    );
    return previous?.status === 'completed' ? fillEmpty(values, context, previous.values) : values;
  },
});

/** The Sprint 3 chain, in priority order (Q2: target first). */
export const DEFAULT_PREFILL_CHAIN: readonly PrefillStrategy[] = Object.freeze([
  TargetPrefill,
  PreviousSetPrefill,
]);

/** Runs the **Chain of Responsibility** from empty values. */
export function prefillSetLog(
  chain: readonly PrefillStrategy[],
  context: PrefillContext,
): SetLogValues {
  return chain.reduce((values, link) => link.fill(values, context), EMPTY_SET_LOG_VALUES);
}
