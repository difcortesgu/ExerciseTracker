import type { AppLifecycleState } from '@shared/application/app-lifecycle';
import type { Unsubscribe } from '@shared/application/subscription';
import type { Instant } from '@shared/domain/instant';
import { ok } from '@shared/domain/result';

import type { LastSessionLogs } from '../../domain/last-session-logs';
import type { PlayerCommand } from '../../domain/player-commands';
import type { SessionRecord, SessionRoutine } from '../../domain/session-record';
import type { SetLogValues } from '../../domain/set-log';
import {
  closeSheet,
  EMPTY_SET_LOG_BOOK,
  replaceSetLogValues,
  type SetLogBook,
  type SetLogRules,
} from '../../domain/set-log-book';
import type { Timeline } from '../../domain/timeline';
import type { Transition } from '../../domain/timer-engine';
import { createWorkoutEventBus } from '../cues/create-workout-event-bus';
import type { ReplayedWorkout } from '../resume/replay-timed-journal';

import type { BackgroundCuesStatus } from './background-cues';
import type { SessionEvent } from './session-events';
import { createSessionJournal } from './session-journal';
import { createSessionSaver } from './session-saver';
import { buildSnapshot, recordOf, sameSnapshot, withSetLogs } from './session-snapshot';
import { lifecycleEvent, recordAll, releaseSounds } from './session-support';
import type { WorkoutSession, WorkoutSessionDependencies } from './workout-session';
import type { WorkoutNotice, WorkoutSnapshot } from './workout-snapshot';

/** What one session is started with (by `StartWorkout` or `ResumeWorkout`). */
export interface WorkoutSessionInput {
  /** The routine as played (snapshot for the record). */
  readonly routine: SessionRoutine;
  readonly timeline: Timeline;
  readonly notices: readonly WorkoutNotice[];
  /** Whether lock-screen notifications cue this workout (S4-13). */
  readonly backgroundCues: BackgroundCuesStatus;
  /** The saved logs the prefill chain may read (S4-10). */
  readonly lastSession: LastSessionLogs;
  /** `null`: a new workout (journal begun, `start` applied); else the replayed journal (S4-09). */
  readonly restored: ReplayedWorkout | null;
  /**
   * Called once, synchronously, when the session is disposed (frees the one-workout slot, A2).
   * `settled` resolves (never rejects) once the `SessionDisposed` deliveries and the sound release
   * have landed: the next session prepares the shared cue outputs only after it (ADR-006 D7, M1).
   */
  readonly onDispose: (settled: Promise<void>) => void;
}

/**
 * **Factory** of a started workout session (S3-11, S3-15, S4-09, ADR-006 §T2): a new one applies
 * `start` at `clock.now()`, a restored one continues from the replayed journal at `clock.now()`;
 * both start the display ticker and watch the app state. Every command and tick goes through the
 * engine at `clock.now()`, its events go to the session's event bus (**Observer**) and to the
 * set-log book, then a new snapshot is offered to listeners. Accepted commands and logged sets are
 * journaled before they return (**Command log**); the journal is removed once the record is saved.
 * Background: ticker stopped, `SessionBackgrounded`; return: `advanceTo(now)` (catch-up events
 * are stale, so no cue replays), then `SessionForegrounded` and the ticker while still running.
 */
export function createWorkoutSession(
  dependencies: WorkoutSessionDependencies,
  input: WorkoutSessionInput,
): WorkoutSession {
  const { clock, engine, registry, logger, ticker } = dependencies;
  const bus = createWorkoutEventBus(dependencies.cueSubscribers);
  const rules: SetLogRules = {
    timeline: input.timeline,
    registry,
    prefillChain: dependencies.prefillChain,
    lastSession: input.lastSession,
  };
  const listeners = new Set<() => void>();
  let state = input.restored?.state ?? engine.idle(input.timeline);
  let book = input.restored?.book ?? EMPTY_SET_LOG_BOOK;
  let record: SessionRecord | null = null;
  let notices = input.notices;
  let delivery: Promise<void> = Promise.resolve();
  let stopTicker: Unsubscribe | null = null;
  let disposed = false;

  const journal = createSessionJournal(dependencies.journal, logger, () => {
    if (notices.includes('progressNotSaved')) return;
    notices = Object.freeze([...notices, 'progressNotSaved']);
    refresh(clock.now());
  });
  const saver = createSessionSaver({
    recorder: dependencies.sessionRecorder,
    logger,
    onChange: () => refresh(clock.now()),
    onSaved: () => journal.clear(),
  });

  const snapshotAt = (now: Instant): WorkoutSnapshot =>
    buildSnapshot({
      routineName: input.routine.name,
      state,
      now,
      engine,
      registry,
      book,
      record,
      save: saver.state(),
      backgroundCues: input.backgroundCues,
      notices,
    });
  let current = snapshotAt(clock.now());

  // Deliveries are chained so the cues of successive transitions keep their order.
  const publish = (events: readonly SessionEvent[], now: Instant): void => {
    if (events.length === 0) return;
    delivery = delivery
      .then(() => bus.publish(events, { now }))
      .catch((error: unknown) => {
        logger.error('Workout events could not be delivered.', { cause: String(error) });
      });
  };

  function refresh(now: Instant): void {
    const next = snapshotAt(now);
    if (sameSnapshot(current, next)) return;
    current = next;
    [...listeners].forEach((listener) => listener());
  }

  const stopTicking = (): void => {
    stopTicker?.();
    stopTicker = null;
  };

  const absorb = (
    transition: Transition,
    now: Instant,
    after: readonly SessionEvent[] = [],
  ): void => {
    state = transition.state;
    changeBook(recordAll(book, transition.events, rules, now));
    record ??= recordOf({
      routine: input.routine,
      state,
      registry,
      book,
      newId: () => dependencies.idGenerator.next(),
    });
    publish([...transition.events, ...after], now);
    if (record !== null) {
      stopTicking();
      saver.save(record);
    }
    refresh(now);
  };

  /** Every log the change created or replaced is journaled (replay needs no prefill source). */
  const changeBook = (next: SetLogBook): void => {
    next.entries
      .filter((entry) => !book.entries.includes(entry))
      .forEach((entry) => journal.append({ type: 'setLog', log: entry.log }));
    book = next;
  };

  const tick = (): void => {
    const now = clock.now();
    absorb(engine.advanceTo(state, now), now);
  };

  // Only called while stopped: at start and on return from the background.
  const startTicking = (): void => {
    stopTicker = ticker.start(tick);
  };

  /** Catch-up to now (return from the background or a resume), then ticking while running. */
  const continueAtNow = (): void => {
    const now = clock.now();
    const transition = engine.advanceTo(state, now);
    const running = transition.state.phase.name !== 'finished';
    absorb(transition, now, running ? [lifecycleEvent('SessionForegrounded', now)] : []);
    if (running) startTicking();
  };

  const onAppState = (appState: AppLifecycleState): void => {
    if (appState === 'active') {
      continueAtNow();
      return;
    }
    const now = clock.now();
    stopTicking();
    publish([lifecycleEvent('SessionBackgrounded', now)], now);
  };

  const session: WorkoutSession = {
    snapshot: () => current,
    subscribe(listener) {
      const registration = () => listener();
      listeners.add(registration);
      return () => {
        listeners.delete(registration);
      };
    },
    dispatch(command: PlayerCommand) {
      const now = clock.now();
      const applied = engine.apply(state, command, now);
      if (!applied.ok) return applied;
      // The accepted command(s) the engine logged, journaled before dispatch returns.
      applied.value.state.commandLog
        .slice(state.commandLog.length)
        .forEach((recorded) => journal.append({ type: 'command', command: recorded }));
      absorb(applied.value, now);
      return ok(current);
    },
    logSet(stepIndex: number, values: SetLogValues) {
      const replaced = replaceSetLogValues(book, stepIndex, values);
      if (!replaced.ok) return replaced;
      changeBook(replaced.value);
      if (record !== null) record = withSetLogs(record, book);
      refresh(clock.now());
      return ok(current);
    },
    closeLogSheet() {
      book = closeSheet(book);
      refresh(clock.now());
    },
    retrySave() {
      saver.retry();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopTicking();
      unsubscribeLifecycle();
      const now = clock.now();
      publish([lifecycleEvent('SessionDisposed', now)], now);
      delivery = releaseSounds(delivery, dependencies.audioCuePlayer, logger);
      input.onDispose(delivery);
    },
  };

  if (input.restored === null) {
    const startedAt = clock.now();
    journal.begin({ kind: 'timed', routine: input.routine, timeline: input.timeline, startedAt });
    session.dispatch({ type: 'start' });
    startTicking();
  } else {
    continueAtNow();
  }
  const unsubscribeLifecycle = dependencies.appLifecycle.subscribe(onAppState);
  return Object.freeze(session);
}
