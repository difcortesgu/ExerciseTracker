import { toMilliseconds } from '@shared/domain/duration';
import { parseSessionId, type SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';

import type { EngineState, Phase, StepTiming } from '../../domain/engine-state';
import { stepAt } from '../../domain/engine-support';
import { nextPlayedStep, positionOf } from '../../domain/position';
import {
  buildSessionRecord,
  type SessionRecord,
  type SessionRoutine,
} from '../../domain/session-record';
import { sheetEntryOf, type SetLogBook } from '../../domain/set-log-book';
import type { StepKindRegistry } from '../../domain/step-kind';
import type { TimerEngine } from '../../domain/timer-engine';

import type { BackgroundCuesStatus } from './background-cues';
import type { SessionSaveState } from './session-save-state';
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
  readonly record: SessionRecord | null;
  readonly save: SessionSaveState | null;
  readonly backgroundCues: BackgroundCuesStatus;
  readonly notices: readonly WorkoutNotice[];
}

const currentIndexOf = (phase: Phase): number | null =>
  'run' in phase ? phase.run.stepIndex : null;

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
    save: source.save,
    backgroundCues: source.backgroundCues,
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
    previous.save === next.save &&
    previous.backgroundCues === next.backgroundCues &&
    previous.notices === next.notices
  );
}

/** What a finished session's record is built from. */
export interface RecordSource {
  readonly routine: SessionRoutine;
  readonly state: EngineState;
  readonly registry: StepKindRegistry;
  readonly book: SetLogBook;
  /** A new id from the `IdGenerator`; called only once the workout is finished. */
  readonly newId: () => string;
}

/** The record of a finished workout, or `null` while it runs (S3-11, S4-06). */
/** A new session id; an empty one from the `IdGenerator` is a programmer error. */
export function newSessionId(next: string): SessionId {
  const id = parseSessionId(next);
  if (!id.ok) throw new Error('The id generator returned an empty session id.');
  return id.value;
}

export function recordOf(source: RecordSource): SessionRecord | null {
  if (source.state.phase.name !== 'finished') return null;
  return buildSessionRecord({
    id: newSessionId(source.newId()),
    routine: source.routine,
    state: source.state,
    registry: source.registry,
    setLogs: source.book.entries.map((entry) => entry.log),
  });
}

/** The record with the set logs edited on the summary. */
export const withSetLogs = (record: SessionRecord, book: SetLogBook): SessionRecord =>
  Object.freeze({ ...record, setLogs: Object.freeze(book.entries.map((entry) => entry.log)) });
