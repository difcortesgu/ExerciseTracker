import type { Routine } from '@modules/routines';
import { toMilliseconds } from '@shared/domain/duration';
import type { Instant } from '@shared/domain/instant';

import type { EngineState, Phase, StepTiming } from '../../domain/engine-state';
import { stepAt } from '../../domain/engine-support';
import { positionOf } from '../../domain/position';
import { sheetEntryOf, type SetLogBook } from '../../domain/set-log-book';
import type { StepKindRegistry } from '../../domain/step-kind';
import type { TimerEngine } from '../../domain/timer-engine';
import type { PlayedStep, Timeline, TimelineStep } from '../../domain/timeline';
import { workoutTotals } from '../../domain/workout-totals';

import type { WorkoutRecord } from './workout-record';
import type { WorkoutNotice, WorkoutSnapshot } from './workout-snapshot';

/**
 * Builds what the player shows (S3-11, MVVM): every value read from the engine at `now`, so
 * presentation does no time math. `sameSnapshot` lets the session keep the previous object when a
 * tick changed nothing (`useSyncExternalStore` needs a stable snapshot).
 */
export interface SnapshotSource {
  readonly routineName: string;
  readonly state: EngineState;
  readonly now: Instant;
  readonly engine: TimerEngine;
  readonly registry: StepKindRegistry;
  readonly book: SetLogBook;
  readonly record: WorkoutRecord | null;
  readonly notices: readonly WorkoutNotice[];
}

const currentIndexOf = (phase: Phase): number | null =>
  'run' in phase ? phase.run.stepIndex : null;

function nextPlayedStep(
  timeline: Timeline,
  index: number,
  registry: StepKindRegistry,
): PlayedStep | null {
  const isPlayed = (step: TimelineStep): step is PlayedStep =>
    registry.strategyFor(step.kind).isPlayedStep && 'rounds' in step;
  return timeline.steps.slice(index + 1).find(isPlayed) ?? null;
}

export function buildSnapshot(source: SnapshotSource): WorkoutSnapshot {
  const { state, now, engine, registry, book } = source;
  const index = currentIndexOf(state.phase);
  const { timeline } = state;
  return Object.freeze({
    routineName: source.routineName,
    phase: state.phase.name,
    current: index === null ? null : stepAt(timeline, index),
    next: index === null ? null : nextPlayedStep(timeline, index, registry),
    timing: engine.timing(state, now),
    position: index === null ? null : positionOf(timeline, index, registry),
    progress: engine.progress(state, now),
    allowedCommands: engine.allowedCommands(state),
    logSheet: sheetEntryOf(book),
    setLogs: book.entries,
    record: source.record,
    notices: source.notices,
  });
}

const timingKey = (timing: StepTiming): string => {
  switch (timing.mode) {
    case 'countdown':
      return `countdown:${toMilliseconds(timing.remaining)}/${toMilliseconds(timing.total)}`;
    case 'elapsed':
      return `elapsed:${toMilliseconds(timing.elapsed)}`;
    default:
      return timing.mode;
  }
};

const sameCommands = (first: ReadonlySet<string>, second: ReadonlySet<string>): boolean =>
  first.size === second.size && [...first].every((command) => second.has(command));

/** Whether `next` shows exactly what `previous` shows. */
export function sameSnapshot(previous: WorkoutSnapshot, next: WorkoutSnapshot): boolean {
  return (
    previous.phase === next.phase &&
    previous.current === next.current &&
    previous.position?.number === next.position?.number &&
    previous.next === next.next &&
    timingKey(previous.timing) === timingKey(next.timing) &&
    previous.progress === next.progress &&
    sameCommands(previous.allowedCommands, next.allowedCommands) &&
    previous.logSheet === next.logSheet &&
    previous.setLogs === next.setLogs &&
    previous.record === next.record &&
    previous.notices === next.notices
  );
}

/** The record of a finished workout, or `null` while it runs (S3-11, S3-20). */
export function recordOf(
  routine: Routine,
  state: EngineState,
  registry: StepKindRegistry,
  book: SetLogBook,
): WorkoutRecord | null {
  const { phase, startedAt } = state;
  if (phase.name !== 'finished' || startedAt === null) return null;
  return Object.freeze({
    routine,
    startedAt,
    finishedAt: phase.at,
    finishReason: phase.reason,
    totals: workoutTotals(state, registry),
    setLogs: Object.freeze(book.entries.map((entry) => entry.log)),
    commandLog: state.commandLog,
  });
}

/** The record with the set logs edited on the summary. */
export const withSetLogs = (record: WorkoutRecord, book: SetLogBook): WorkoutRecord =>
  Object.freeze({ ...record, setLogs: Object.freeze(book.entries.map((entry) => entry.log)) });
