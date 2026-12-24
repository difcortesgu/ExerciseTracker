import { domainError, type DomainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';

import { stepAt } from './engine-support';
import type { LastSessionLogs } from './last-session-logs';
import {
  completedSetLog,
  EMPTY_SET_LOG_VALUES,
  loggedFieldsOf,
  skippedSetLog,
  validateSetLogValues,
  type CompletedSetLog,
  type CompletedSetLogInput,
  type InvalidSetLogError,
  type LoggedField,
  type SetLog,
  type SetLogValues,
} from './set-log';
import { prefillSetLog, type PrefillStrategy } from './set-log-prefill';
import type { StepKindRegistry } from './step-kind';
import type { Timeline, TimelineStep, WorkStep } from './timeline';
import type { WorkoutEvent } from './workout-events';

/**
 * The set logs of one workout and the open log sheet (S3-10, S3-19, S4-03), as immutable values
 * the session swaps on every change. One log per timeline step: a step played again after Back
 * replaces its earlier log (latest wins). Values come only from the prefill chain and validation.
 * Whether a completion opens the sheet is the caller's `fresh` flag (no sheet for a set that ended
 * unseen in a background catch-up or a replay): the staleness rule itself is the application's.
 */
export interface SetLogBook {
  /** In completion order: what the prefill chain reads as "earlier logs". */
  readonly completionOrder: readonly SetLogEntry[];
  /** In timeline order: what the player and the summary list. */
  readonly entries: readonly SetLogEntry[];
  /** Step index of the set whose log sheet is open, or `null`. */
  readonly sheet: number | null;
}

/** A set log with its step and the fields the sheet / summary asks for (in canonical units). */
export interface SetLogEntry {
  readonly stepIndex: number;
  readonly step: WorkStep;
  readonly fields: readonly LoggedField[];
  readonly log: SetLog;
}

export interface CompletedSetLogEntry extends SetLogEntry {
  readonly log: CompletedSetLog;
}

/** What turns engine events into set logs. */
export interface SetLogRules {
  readonly timeline: Timeline;
  readonly registry: StepKindRegistry;
  readonly prefillChain: readonly PrefillStrategy[];
  /** Read by `LastSessionPrefill` (S4-10); `EMPTY_LAST_SESSION` without history. */
  readonly lastSession: LastSessionLogs;
}

/** `replaceSetLogValues` for a step index that has no completed set log. */
export type UnknownSetLogError = DomainError<'workout.unknownSetLog'>;

export const unknownSetLog = (stepIndex: number): UnknownSetLogError =>
  domainError('workout.unknownSetLog', `There is no completed set log for step ${stepIndex}.`, {
    stepIndex,
  });

type StepCompleted = Extract<WorkoutEvent, { readonly type: 'StepCompleted' }>;

function bookOf(completionOrder: readonly SetLogEntry[], sheet: number | null): SetLogBook {
  const entries = [...completionOrder].sort((first, second) => first.stepIndex - second.stepIndex);
  return Object.freeze({
    completionOrder: Object.freeze(completionOrder),
    entries: Object.freeze(entries),
    sheet,
  });
}

export const EMPTY_SET_LOG_BOOK: SetLogBook = bookOf([], null);

const entryOf = (step: WorkStep, log: SetLog): SetLogEntry =>
  Object.freeze({
    stepIndex: log.origin.stepIndex,
    step,
    fields: loggedFieldsOf(step.exercise.trackedMetrics),
    log,
  });

const isCompletedEntry = (entry: SetLogEntry): entry is CompletedSetLogEntry =>
  entry.log.status === 'completed';

/** The step if its kind needs a set log (Strategy) and it is a work step. */
const workStepOf = (step: TimelineStep, registry: StepKindRegistry): WorkStep | null =>
  registry.strategyFor(step.kind).needsSetLog && 'exercise' in step ? step : null;

/** The prefilled log; a prefill the domain rejects falls back to empty values (never lost). */
function completedLogOf(input: CompletedSetLogInput): CompletedSetLog {
  const result = completedSetLog(input);
  return result.ok ? result.value : completedLogOf({ ...input, values: EMPTY_SET_LOG_VALUES });
}

function newLog(book: SetLogBook, step: WorkStep, event: StepCompleted, rules: SetLogRules) {
  const { stepIndex, at: completedAt } = event;
  if (event.outcome === 'skipped') return skippedSetLog({ stepIndex, step, completedAt });
  const values = prefillSetLog(rules.prefillChain, {
    step,
    fields: loggedFieldsOf(step.exercise.trackedMetrics),
    earlierLogs: book.completionOrder.map((entry) => entry.log),
    lastSession: rules.lastSession,
  });
  const duration = event.activeDuration;
  return completedLogOf({ stepIndex, step, values, duration, restTaken: null, completedAt });
}

/** A rest that ended fills `restTaken` of the set right before it. */
function withRestTaken(book: SetLogBook, event: StepCompleted): SetLogBook {
  const previousIndex = event.stepIndex - 1;
  return bookOf(
    book.completionOrder.map((entry) =>
      entry.stepIndex === previousIndex && isCompletedEntry(entry)
        ? entryOf(entry.step, Object.freeze({ ...entry.log, restTaken: event.activeDuration }))
        : entry,
    ),
    book.sheet,
  );
}

function recordCompletion(
  book: SetLogBook,
  event: StepCompleted,
  rules: SetLogRules,
  fresh: boolean,
): SetLogBook {
  const step = stepAt(rules.timeline, event.stepIndex);
  const work = workStepOf(step, rules.registry);
  if (work === null) {
    const isRest = rules.registry.strategyFor(step.kind).runningPhase === 'rest';
    return isRest ? withRestTaken(book, event) : book;
  }
  const log = newLog(book, work, event, rules);
  const others = book.completionOrder.filter((entry) => entry.stepIndex !== event.stepIndex);
  // No sheet for a set that ended unseen: no stack of sheets (S3-19).
  const opensSheet = log.status === 'completed' && fresh;
  return bookOf([...others, entryOf(work, log)], opensSheet ? event.stepIndex : book.sheet);
}

/**
 * Applies one engine event; `fresh` is whether the user saw it happen (it then may open the
 * sheet). Events must be applied in the order the engine returned them.
 */
export function recordEvent(
  book: SetLogBook,
  event: WorkoutEvent,
  rules: SetLogRules,
  fresh: boolean,
): SetLogBook {
  switch (event.type) {
    case 'StepCompleted':
      return recordCompletion(book, event, rules, fresh);
    case 'StepStarted':
      // The next set starting closes the sheet so it never covers that set's Done button.
      return workStepOf(event.step, rules.registry) === null ? book : closeSheet(book);
    case 'WorkoutFinished':
      return closeSheet(book);
    default:
      return book;
  }
}

export function closeSheet(book: SetLogBook): SetLogBook {
  return book.sheet === null ? book : bookOf(book.completionOrder, null);
}

/** The open sheet's entry, or `null`. */
export function sheetEntryOf(book: SetLogBook): CompletedSetLogEntry | null {
  return (
    book.entries.filter(isCompletedEntry).find((entry) => entry.stepIndex === book.sheet) ?? null
  );
}

/** Validated values in place of a completed set's current ones (S3-19, S3-20). */
export function replaceSetLogValues(
  book: SetLogBook,
  stepIndex: number,
  values: SetLogValues,
): Result<SetLogBook, InvalidSetLogError | UnknownSetLogError> {
  const entry = book.entries.filter(isCompletedEntry).find((each) => each.stepIndex === stepIndex);
  if (entry === undefined) return err(unknownSetLog(stepIndex));
  const validated = validateSetLogValues(values, entry.fields);
  if (!validated.ok) return validated;
  const replaced = entryOf(entry.step, Object.freeze({ ...entry.log, values: validated.value }));
  return ok(
    bookOf(
      book.completionOrder.map((each) => (each === entry ? replaced : each)),
      book.sheet,
    ),
  );
}
