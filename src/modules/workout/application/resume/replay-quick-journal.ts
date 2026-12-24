import type { SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';

import type { FinishReason } from '../../domain/engine-state';
import type { SetLog } from '../../domain/set-log';
import type { TimelineExercise } from '../../domain/timeline';
import type { JournalEntry, QuickJournalHeader } from '../ports/journal-store';

/** A quick workout as its journal tells it (S4-09, S4-15). */
export interface ReplayedQuickWorkout {
  /** The id in the journal header, reused for the record (R1). */
  readonly sessionId: SessionId;
  readonly startedAt: Instant;
  /** In the order they were added. */
  readonly exercises: readonly TimelineExercise[];
  /** Every logged set in logging order; the latest entry per set wins. */
  readonly logs: readonly SetLog[];
  readonly finished: { readonly reason: FinishReason; readonly at: Instant } | null;
}

/**
 * **Command log** replay of a quick workout (S4-09, ADR-007 §3): exercises added, sets logged or
 * corrected (latest per `origin.stepIndex` wins), and Finish / End. Entries of a timed workout do
 * not occur in a quick journal and are ignored.
 */
export function replayQuickJournal(
  header: QuickJournalHeader,
  entries: readonly JournalEntry[],
): ReplayedQuickWorkout {
  const exercises: TimelineExercise[] = [];
  const logs = new Map<number, SetLog>();
  let finished: ReplayedQuickWorkout['finished'] = null;
  entries.forEach((entry) => {
    if (entry.type === 'exerciseAdded') exercises.push(entry.exercise);
    if (entry.type === 'setLog') logs.set(entry.log.origin.stepIndex, entry.log);
    if (entry.type === 'quickFinished') finished = { reason: entry.reason, at: entry.at };
  });
  return Object.freeze({
    sessionId: header.sessionId,
    startedAt: header.startedAt,
    exercises: Object.freeze(exercises),
    logs: Object.freeze([...logs.values()].sort((a, b) => a.origin.stepIndex - b.origin.stepIndex)),
    finished,
  });
}
