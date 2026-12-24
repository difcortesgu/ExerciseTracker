import type {
  Journal,
  JournalEntry,
  QuickJournalHeader,
  TimedJournalHeader,
  JournalStore,
} from '@modules/workout/application/ports/journal-store';
import { parseRoutineId, parseSessionId } from '@shared/domain/ids';

import { aCompletedSetLog, anAdHocSetLog, aSkippedSetLog } from '../../builders/set-log.builder';
import { aDemoTimeline, aTimelineExercise } from '../../builders/timeline.builder';
import { unwrap } from '../../support/unwrap';
import { at } from '../../support/workout-engine';
import { defineContract } from '../contract-harness';

export const aTimedJournalHeader = (): TimedJournalHeader =>
  Object.freeze({
    kind: 'timed',
    sessionId: unwrap(parseSessionId('journal-session')),
    routine: Object.freeze({ id: unwrap(parseRoutineId('demo')), name: 'Demo circuit' }),
    timeline: aDemoTimeline(),
    startedAt: at(0),
  });

export const aQuickJournalHeader = (): QuickJournalHeader =>
  Object.freeze({
    kind: 'quick',
    sessionId: unwrap(parseSessionId('journal-session')),
    startedAt: at(0),
  });

/** One entry of each type, in a plausible order. */
export const someJournalEntries = (): readonly JournalEntry[] => [
  { type: 'command', command: { command: { type: 'start' }, at: at(0) } },
  { type: 'command', command: { command: { type: 'pause' }, at: at(12.5) } },
  { type: 'setLog', log: aCompletedSetLog({ stepIndex: 3, restTakenSeconds: 20 }) },
  { type: 'setLog', log: aSkippedSetLog({ stepIndex: 5 }) },
  { type: 'setLog', log: anAdHocSetLog({ stepIndex: 6, setNumber: 2 }) },
  {
    type: 'exerciseAdded',
    exercise: aTimelineExercise('row', 'Row', ['weight', 'distance']),
    at: at(30),
  },
  { type: 'quickFinished', reason: 'ended', at: at(40) },
];

/**
 * Contract of the workout journal (S4-09, ADR-007 §3): `SqliteJournalStore` and
 * `InMemoryJournalStore` are interchangeable. At most one journal; entries come back in append
 * order and equal to what was written; synchronous and never throwing.
 */
export const describeJournalStoreContract = defineContract<JournalStore>(
  'JournalStore',
  (subject) => {
    const store = () => subject();

    it('has no journal at first', () => {
      expect(store().load()).toEqual({ ok: true, value: null });
    });

    it('returns an equal header and every entry in append order', () => {
      const entries = someJournalEntries();
      unwrap(store().begin(aTimedJournalHeader()));
      entries.forEach((entry) => unwrap(store().append(entry)));

      const expected: Journal = { header: aTimedJournalHeader(), entries };
      expect(store().load()).toEqual({ ok: true, value: expected });
    });

    it('keeps a quick workout header', () => {
      unwrap(store().begin(aQuickJournalHeader()));

      expect(store().load()).toEqual({
        ok: true,
        value: { header: aQuickJournalHeader(), entries: [] },
      });
    });

    it('replaces the journal and its entries on begin', () => {
      unwrap(store().begin(aTimedJournalHeader()));
      unwrap(store().append({ type: 'quickFinished', reason: 'completed', at: at(1) }));

      unwrap(store().begin(aQuickJournalHeader()));

      expect(unwrap(store().load())).toEqual({ header: aQuickJournalHeader(), entries: [] });
    });

    it('refuses an entry when there is no journal', () => {
      expect(store().append({ type: 'quickFinished', reason: 'completed', at: at(1) })).toEqual({
        ok: false,
        error: expect.objectContaining({ code: 'workout.journalStorage' }),
      });
    });

    it('clears the journal; clearing again is harmless', () => {
      unwrap(store().begin(aTimedJournalHeader()));
      unwrap(store().append({ type: 'quickFinished', reason: 'completed', at: at(1) }));

      unwrap(store().clear());
      unwrap(store().clear());

      expect(store().load()).toEqual({ ok: true, value: null });
    });
  },
);
