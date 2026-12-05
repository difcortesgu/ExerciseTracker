import type { SetLog, SetLogValues, LoggedField } from './set-log';
import type { WorkStep } from './timeline';

/**
 * Prefill of a set log as a **Chain of Responsibility** of **Strategies** (S3-10, Q1/Q2,
 * ADR-006 §T7): starting from empty values, each link fills only fields that are still `null`
 * and among `context.fields`, then passes the values on. Order = priority. RPE is never prefilled
 * (Q10).
 *
 * Phase 2 (core-dev, test-first), in this file:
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
