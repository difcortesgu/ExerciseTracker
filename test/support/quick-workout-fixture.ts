import {
  createQuickWorkoutSession,
  type QuickWorkoutSessionDependencies,
} from '@modules/workout/application/quick/create-quick-workout-session';
import type { QuickWorkoutSession } from '@modules/workout/application/quick/quick-workout-session';
import { replayQuickJournal } from '@modules/workout/application/resume/replay-quick-journal';
import { DEFAULT_PREFILL_CHAIN, LastSessionPrefill } from '@modules/workout/domain/set-log-prefill';
import type { IdGenerator } from '@shared/application/id-generator';

import { seconds } from '../builders/builder-support';
import { FakeClock } from '../fakes/fake-clock';
import { InMemoryJournalStore } from '../fakes/in-memory-journal-store';
import { ManualTicker } from '../fakes/manual-ticker';
import { RecordingLogger } from '../fakes/recording-logger';
import { RecordingSessionRecorder } from '../fakes/recording-session-recorder';
import { SequentialIdGenerator } from '../fakes/sequential-id-generator';
import { StubLastSessionLookup } from '../fakes/stub-last-session-lookup';

import { unwrap } from './unwrap';

interface QuickFixtureOptions {
  readonly journal?: InMemoryJournalStore;
  readonly recorder?: RecordingSessionRecorder;
  readonly lastSession?: StubLastSessionLookup;
  readonly idGenerator?: IdGenerator;
}

/**
 * A real quick workout session (S4-15) over fakes only: `FakeClock` at T0, `ManualTicker`, the
 * in-memory journal, a recording session recorder and a stubbed last-session lookup.
 * `start()` begins a new one, `resume()` replays the journal.
 */
export function aQuickWorkoutFixture(options: QuickFixtureOptions = {}) {
  const clock = new FakeClock();
  const ticker = new ManualTicker();
  const logger = new RecordingLogger();
  const journal = options.journal ?? new InMemoryJournalStore();
  const recorder = options.recorder ?? new RecordingSessionRecorder();
  const lastSession = options.lastSession ?? new StubLastSessionLookup();
  const dependencies: QuickWorkoutSessionDependencies = {
    clock,
    ticker,
    logger,
    prefillChain: [...DEFAULT_PREFILL_CHAIN, LastSessionPrefill],
    idGenerator: options.idGenerator ?? new SequentialIdGenerator('session'),
    sessionRecorder: recorder.record,
    journal,
    lastSessionLookup: lastSession.lookup,
  };
  let disposals = 0;
  const onDispose = () => {
    disposals += 1;
  };

  const start = (): QuickWorkoutSession =>
    createQuickWorkoutSession(dependencies, { restored: null, onDispose });

  const resume = (): QuickWorkoutSession => {
    const stored = unwrap(journal.load());
    if (stored?.header.kind !== 'quick') throw new Error('The fixture has no quick journal.');
    return createQuickWorkoutSession(dependencies, {
      restored: replayQuickJournal(stored.header, stored.entries),
      onDispose,
    });
  };

  return {
    clock,
    ticker,
    logger,
    journal,
    recorder,
    dependencies,
    start,
    resume,
    get disposals() {
      return disposals;
    },
    elapse(amount: number): void {
      clock.advanceBy(seconds(amount));
    },
    tickAfter(amount: number): void {
      clock.advanceBy(seconds(amount));
      ticker.tick();
    },
  };
}
