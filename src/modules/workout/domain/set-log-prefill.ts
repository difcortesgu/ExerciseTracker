import type { LastSessionLogs } from './last-session-logs';
import {
  EMPTY_SET_LOG_VALUES,
  type CompletedSetLog,
  type LoggedField,
  type SetLog,
  type SetLogValues,
} from './set-log';
import type { ExerciseId } from '@shared/domain/ids';

import type {
  PlanNodeId,
  RepsWorkStep,
  RoundPosition,
  TimelineExercise,
  WorkStep,
} from './timeline';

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
 * - `LastSessionPrefill` (3. the last session, S4-10), appended to the chain at the composition
 *   root, reading `context.lastSession`; the existing links did not change (Open/Closed).
 */

export interface PrefillContext {
  readonly step: WorkStep;
  readonly fields: readonly LoggedField[];
  /** Logs of this workout so far, in completion order. */
  readonly earlierLogs: readonly SetLog[];
  /** The saved logs `LastSessionPrefill` reads (S4-10); `EMPTY_LAST_SESSION` without history. */
  readonly lastSession: LastSessionLogs;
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

/** The step id of a quick-workout set of `exerciseId` (S4-15): one "step" per exercise. */
const adHocStepIdOf = (exerciseId: ExerciseId): PlanNodeId => `adHoc:${exerciseId}`;

/**
 * The next set `setNumber` of `exercise` in a quick workout (S4-15, Q2), as the step the prefill
 * chain reads: rep-based, no target, its own step id per exercise.
 */
export function adHocWorkStep(exercise: TimelineExercise, setNumber: number): RepsWorkStep {
  return Object.freeze({
    kind: 'work-reps',
    duration: null,
    reps: null,
    exercise,
    exerciseStepId: adHocStepIdOf(exercise.id),
    set: Object.freeze({ number: setNumber, of: setNumber }),
    target: Object.freeze({}),
    path: Object.freeze([]),
    rounds: Object.freeze([]),
  });
}

/** The step a log belongs to: its routine step, or its exercise's ad-hoc step. */
const stepIdOf = (log: SetLog): PlanNodeId =>
  log.origin.kind === 'planned' ? log.origin.exerciseStepId : adHocStepIdOf(log.exerciseId);

/** Link 2 (**Strategy**): the latest completed log of the same exercise step in this workout. */
export const PreviousSetPrefill: PrefillStrategy = Object.freeze({
  name: 'PreviousSetPrefill',
  fill: (values: SetLogValues, context: PrefillContext): SetLogValues => {
    const previous = context.earlierLogs.findLast(
      (log) => log.status === 'completed' && stepIdOf(log) === context.step.exerciseStepId,
    );
    return previous?.status === 'completed' ? fillEmpty(values, context, previous.values) : values;
  },
});

const sameRounds = (first: readonly RoundPosition[], second: readonly RoundPosition[]): boolean =>
  first.length === second.length &&
  first.every(
    (round, index) =>
      round.blockId === second[index]?.blockId && round.number === second[index]?.number,
  );

/** The same step: exercise step, rounds and set number (the routine may have changed since). */
const isSameStep = (log: CompletedSetLog, step: WorkStep): boolean =>
  log.origin.kind === 'planned' &&
  log.origin.exerciseStepId === step.exerciseStepId &&
  log.origin.setNumber === step.set.number &&
  sameRounds(log.origin.rounds, step.rounds);

const isSameExerciseSet = (log: CompletedSetLog, step: WorkStep): boolean =>
  log.exerciseId === step.exercise.id && log.origin.setNumber === step.set.number;

const isCompleted = (log: SetLog): log is CompletedSetLog => log.status === 'completed';

/**
 * Link 3 (**Strategy**, S4-10, Q7, ADR-007 §4): the last session's values, stateless (the logs come
 * in `context.lastSession`): first the same step in the newest session of the routine, then the
 * same exercise and set number in the newest session containing it. Skipped logs give nothing.
 */
export const LastSessionPrefill: PrefillStrategy = Object.freeze({
  name: 'LastSessionPrefill',
  fill: (values: SetLogValues, context: PrefillContext): SetLogValues => {
    const { sameRoutine, sameExercise } = context.lastSession;
    const sameStep = sameRoutine.filter(isCompleted).find((log) => isSameStep(log, context.step));
    const sameSet = sameExercise
      .filter(isCompleted)
      .find((log) => isSameExerciseSet(log, context.step));
    return [sameStep, sameSet].reduce<SetLogValues>(
      (filled, log) => (log === undefined ? filled : fillEmpty(filled, context, log.values)),
      values,
    );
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
