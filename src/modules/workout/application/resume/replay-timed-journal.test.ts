import * as fc from 'fast-check';

import { aCommandScript } from '@test/builders/engine-script.arbitrary';
import { aWorkoutTimeline } from '@test/builders/timeline.arbitrary';
import { aCompletedSetLog, aSkippedSetLog } from '@test/builders/set-log.builder';
import { aDemoTimeline } from '@test/builders/timeline.builder';
import { aTimedJournalHeader } from '@test/contracts/workout/journal-store.contract';
import { unwrap } from '@test/support/unwrap';
import { afterScript, anEngine, at, runScript } from '@test/support/workout-engine';

import { EMPTY_LAST_SESSION } from '../../domain/last-session-logs';
import { EMPTY_SET_LOG_BOOK, recordEvent, type SetLogRules } from '../../domain/set-log-book';
import { DEFAULT_PREFILL_CHAIN } from '../../domain/set-log-prefill';
import { BUILT_IN_STEP_KINDS, createStepKindRegistry } from '../../domain/step-kind';
import type { Timeline } from '../../domain/timeline';
import type { JournalEntry } from '../ports/journal-store';

import { replayTimedJournal } from './replay-timed-journal';

const registry = createStepKindRegistry(BUILT_IN_STEP_KINDS);
const engine = anEngine();
const services = {
  engine,
  registry,
  prefillChain: DEFAULT_PREFILL_CHAIN,
  lastSession: EMPTY_LAST_SESSION,
};
const rulesOf = (timeline: Timeline): SetLogRules => ({
  timeline,
  registry,
  prefillChain: DEFAULT_PREFILL_CHAIN,
  lastSession: EMPTY_LAST_SESSION,
});

describe('replayTimedJournal (S4-09, ADR-006 §1)', () => {
  it('rebuilds the state and set logs the workout had, as if the app never died (property)', () => {
    fc.assert(
      fc.property(aWorkoutTimeline(), aCommandScript(), (timeline, script) => {
        const run = runScript(engine, timeline, script);
        const now = afterScript(script, 5_000);
        const caughtUp = engine.advanceTo(run.final, now);
        const book = [...run.events, ...caughtUp.events].reduce(
          (current, event) => recordEvent(current, event, rulesOf(timeline), false),
          EMPTY_SET_LOG_BOOK,
        );
        const entries: JournalEntry[] = run.final.commandLog.map((command) => ({
          type: 'command',
          command,
        }));

        const replayed = unwrap(
          replayTimedJournal(services, { ...aTimedJournalHeader(), timeline }, entries),
        );
        const replayedNow = engine.advanceTo(replayed.state, now);

        expect(replayedNow.state).toEqual(caughtUp.state);
        expect(
          replayedNow.events.reduce(
            (current, event) => recordEvent(current, event, rulesOf(timeline), false),
            replayed.book,
          ).entries,
        ).toEqual(book.entries);
      }),
    );
  });

  it('applies the journaled set values, the latest per step winning', () => {
    const header = aTimedJournalHeader();
    const commands: JournalEntry[] = [
      { type: 'command', command: { command: { type: 'start' }, at: at(0) } },
      { type: 'command', command: { command: { type: 'skip' }, at: at(1) } },
      { type: 'command', command: { command: { type: 'pause' }, at: at(45) } },
    ];
    const log = unwrap(replayTimedJournal(services, header, commands)).book.entries[0]?.log;
    if (log?.status !== 'completed') throw new Error('Pushups completed at 41 s.');
    const logged = (reps: number): JournalEntry => ({
      type: 'setLog',
      log: { ...log, values: { ...log.values, reps } },
    });

    const replayed = unwrap(
      replayTimedJournal(services, header, [...commands, logged(10), logged(15)]),
    );

    expect(replayed.book.entries[0]?.log).toMatchObject({ values: { reps: 15 } });
    expect(replayed.book.sheet).toBeNull();
  });

  it('reports a journaled set the book cannot take as a corrupt journal', () => {
    const header = aTimedJournalHeader();
    const [, , , squats] = header.timeline.steps;
    if (squats === undefined || !('exercise' in squats)) throw new Error('Step 3 is Squats.');
    const log = aCompletedSetLog({ stepIndex: 3, step: squats });

    expect(replayTimedJournal(services, header, [{ type: 'setLog', log }])).toEqual({
      ok: false,
      error: expect.objectContaining({ code: 'workout.journalCorrupt' }),
    });
  });

  it('reports a command the engine refuses as a corrupt journal', () => {
    const entries: JournalEntry[] = [
      { type: 'command', command: { command: { type: 'resume' }, at: at(0) } },
      { type: 'command', command: { command: { type: 'start' }, at: at(1) } },
    ];

    expect(replayTimedJournal(services, aTimedJournalHeader(), entries)).toEqual({
      ok: false,
      error: expect.objectContaining({ code: 'workout.journalCorrupt' }),
    });
  });

  it('takes a skipped set and entries of other workout kinds as they are', () => {
    const header = aTimedJournalHeader();
    const entries: JournalEntry[] = [
      { type: 'setLog', log: aSkippedSetLog({ stepIndex: 3 }) },
      { type: 'quickFinished', reason: 'ended', at: at(1) },
    ];

    expect(unwrap(replayTimedJournal(services, header, entries)).book).toBe(EMPTY_SET_LOG_BOOK);
  });

  it('starts from idle over the header timeline when there are no entries', () => {
    const replayed = unwrap(replayTimedJournal(services, aTimedJournalHeader(), []));

    expect(replayed.state).toEqual(engine.idle(aDemoTimeline()));
  });
});
