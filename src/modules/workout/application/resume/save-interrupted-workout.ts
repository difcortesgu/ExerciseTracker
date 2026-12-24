import type { IdGenerator } from '@shared/application/id-generator';
import type { Logger } from '@shared/application/logger';
import type { SessionId } from '@shared/domain/ids';
import { err, ok, type Result } from '@shared/domain/result';

import { EMPTY_LAST_SESSION } from '../../domain/last-session-logs';
import { buildSessionRecord, type SessionRecord } from '../../domain/session-record';
import { recordEvent } from '../../domain/set-log-book';
import type { PrefillStrategy } from '../../domain/set-log-prefill';
import type { StepKindRegistry } from '../../domain/step-kind';
import type { TimerEngine, Transition } from '../../domain/timer-engine';
import { journalCorrupt, type JournalStore, type TimedJournalHeader } from '../ports/journal-store';
import type { SessionRecorder } from '../ports/session-recorder';
import { sessionSaveFailed } from '../session/session-save-state';
import { newSessionId } from '../session/session-snapshot';

import { replayTimedJournal, type ReplayedWorkout } from './replay-timed-journal';
import { lastJournaledInstant, logged, noJournal } from './resume-use-cases';
import type { SaveInterruptedWorkout } from './resume-workout';

export interface SaveInterruptedWorkoutDependencies {
  readonly journal: JournalStore;
  readonly engine: TimerEngine;
  readonly registry: StepKindRegistry;
  readonly prefillChain: readonly PrefillStrategy[];
  readonly idGenerator: IdGenerator;
  readonly sessionRecorder: SessionRecorder;
  readonly logger: Logger;
}

type Interrupted = Result<SessionRecord, ReturnType<typeof journalCorrupt>>;

/** The replayed workout ended early at `endedAt` (unless it had already finished by then). */
function endedRecord(
  deps: SaveInterruptedWorkoutDependencies,
  header: TimedJournalHeader,
  replayed: ReplayedWorkout,
  endedAt: ReturnType<typeof lastJournaledInstant>,
): Interrupted {
  const advanced = deps.engine.advanceTo(replayed.state, endedAt);
  const ended: Result<Transition, unknown> =
    advanced.state.phase.name === 'finished'
      ? ok(advanced)
      : deps.engine.apply(advanced.state, { type: 'end' }, endedAt);
  if (!ended.ok) return err(journalCorrupt('the interrupted workout cannot be ended'));
  const rules = {
    timeline: header.timeline,
    registry: deps.registry,
    prefillChain: deps.prefillChain,
    lastSession: EMPTY_LAST_SESSION,
  };
  const book = [...advanced.events, ...(ended.value === advanced ? [] : ended.value.events)].reduce(
    (current, event) => recordEvent(current, event, rules, false),
    replayed.book,
  );
  return ok(
    buildSessionRecord({
      id: newSessionId(deps.idGenerator.next()),
      routine: header.routine,
      state: ended.value.state,
      registry: deps.registry,
      setLogs: book.entries.map((entry) => entry.log),
    }),
  );
}

/**
 * Use case (S4-09, Q6): a journal too old to resume is saved as "Ended early" at its last
 * journaled instant through `SessionRecorder`; the journal is removed only once saved.
 */
export function createSaveInterruptedWorkout(
  deps: SaveInterruptedWorkoutDependencies,
): SaveInterruptedWorkout {
  const save: SaveInterruptedWorkout = async () => {
    const loaded = deps.journal.load();
    if (!loaded.ok) return loaded;
    if (loaded.value === null) return err(noJournal());
    const { header, entries } = loaded.value;
    if (header.kind === 'quick') {
      return err(journalCorrupt('quick workouts are saved from S4-15 on'));
    }
    // Every created log was journaled, so the replay needs no last-session prefill source.
    const replayed = replayTimedJournal(
      { ...deps, lastSession: EMPTY_LAST_SESSION },
      header,
      entries,
    );
    if (!replayed.ok) return replayed;
    const record = endedRecord(deps, header, replayed.value, lastJournaledInstant(loaded.value));
    if (!record.ok) return record;
    const saved = await deps.sessionRecorder(record.value);
    if (!saved.ok) return err(sessionSaveFailed(saved.error));
    deps.journal.clear();
    return ok<SessionId>(record.value.id);
  };
  return async () =>
    logged(deps.logger, 'The interrupted workout could not be saved.', await save());
}
