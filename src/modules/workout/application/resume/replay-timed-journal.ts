import type { SessionId } from '@shared/domain/ids';
import { err, map, ok, type Result } from '@shared/domain/result';

import type { EngineState } from '../../domain/engine-state';
import type { LastSessionLogs } from '../../domain/last-session-logs';
import {
  EMPTY_SET_LOG_BOOK,
  recordEvent,
  replaceSetLogValues,
  type SetLogBook,
} from '../../domain/set-log-book';
import type { PrefillStrategy } from '../../domain/set-log-prefill';
import type { StepKindRegistry } from '../../domain/step-kind';
import type { TimerEngine } from '../../domain/timer-engine';
import {
  journalCorrupt,
  type JournalCorruptError,
  type JournalEntry,
  type TimedJournalHeader,
} from '../ports/journal-store';

/** The engine state and set-log book a timed journal leads to (before `advanceTo(now)`). */
export interface ReplayedWorkout {
  /** The id in the journal header, reused for the record (R1). */
  readonly sessionId: SessionId;
  readonly state: EngineState;
  readonly book: SetLogBook;
}

export interface ReplayServices {
  readonly engine: TimerEngine;
  readonly registry: StepKindRegistry;
  readonly prefillChain: readonly PrefillStrategy[];
  /** Prefill source for logs the replay creates; journaled values win over it anyway. */
  readonly lastSession: LastSessionLogs;
}

interface Replay {
  readonly state: EngineState;
  readonly book: SetLogBook;
}

/**
 * **Command log** replay (S4-09, ADR-006 §1/§2, ADR-007 §3): applies every journaled command at
 * its instant, exactly as `TimerEngine.replay` does, but keeps the events so the set-log book is
 * rebuilt from them (no sheet: nothing was seen) and then takes the journaled values (latest per
 * step wins). The caller advances the result to `now`, like a return from the background. A
 * command the engine refuses or a set the book cannot take means a corrupt journal.
 */
export function replayTimedJournal(
  services: ReplayServices,
  header: TimedJournalHeader,
  entries: readonly JournalEntry[],
): Result<ReplayedWorkout, JournalCorruptError> {
  const rules = {
    timeline: header.timeline,
    registry: services.registry,
    prefillChain: services.prefillChain,
    lastSession: services.lastSession,
  };
  const step = (replay: Replay, entry: JournalEntry): Result<Replay, JournalCorruptError> => {
    if (entry.type === 'command') {
      const applied = services.engine.apply(replay.state, entry.command.command, entry.command.at);
      if (!applied.ok) return err(journalCorrupt(applied.error.message));
      const book = applied.value.events.reduce(
        (current, event) => recordEvent(current, event, rules, false),
        replay.book,
      );
      return ok({ state: applied.value.state, book });
    }
    if (entry.type !== 'setLog' || entry.log.status !== 'completed') return ok(replay);
    const replaced = replaceSetLogValues(replay.book, entry.log.origin.stepIndex, entry.log.values);
    return replaced.ok
      ? ok({ state: replay.state, book: replaced.value })
      : err(journalCorrupt(replaced.error.message));
  };
  const replayed = entries.reduce<Result<Replay, JournalCorruptError>>(
    (replay, entry) => (replay.ok ? step(replay.value, entry) : replay),
    ok({ state: services.engine.idle(header.timeline), book: EMPTY_SET_LOG_BOOK }),
  );
  return map(replayed, ({ state, book }) => ({ sessionId: header.sessionId, state, book }));
}
