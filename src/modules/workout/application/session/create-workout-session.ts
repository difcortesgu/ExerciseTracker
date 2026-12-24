import type { AppLifecycleState } from '@shared/application/app-lifecycle';
import type { Unsubscribe } from '@shared/application/subscription';
import type { Instant } from '@shared/domain/instant';
import { ok } from '@shared/domain/result';

import type { PlayerCommand } from '../../domain/player-commands';
import type { SessionRecord, SessionRoutine } from '../../domain/session-record';
import type { SetLogValues } from '../../domain/set-log';
import type { Timeline } from '../../domain/timeline';
import type { Transition } from '../../domain/timer-engine';

import {
  closeSheet,
  EMPTY_SET_LOG_BOOK,
  recordEvent,
  replaceSetLogValues,
  type SetLogBook,
  type SetLogRules,
} from '../../domain/set-log-book';
import type { WorkoutEvent } from '../../domain/workout-events';
import { createWorkoutEventBus } from '../cues/create-workout-event-bus';
import { isStaleEvent } from '../cues/stale-events';
import type { BackgroundCuesStatus } from './background-cues';
import type { SessionEvent, SessionLifecycleEvent } from './session-events';
import { buildSnapshot, recordOf, sameSnapshot, withSetLogs } from './session-snapshot';
import type { WorkoutSession, WorkoutSessionDependencies } from './workout-session';
import type { WorkoutNotice, WorkoutSnapshot } from './workout-snapshot';
import { createSessionSaver } from './session-saver';
import { STALE_CUE_THRESHOLD } from './workout-timing';

/** What one session is started with (by `StartWorkout`). */
export interface WorkoutSessionInput {
  /** The routine as played (snapshot for the record). */
  readonly routine: SessionRoutine;
  readonly timeline: Timeline;
  readonly notices: readonly WorkoutNotice[];
  /** Whether lock-screen notifications cue this workout (S4-13). */
  readonly backgroundCues: BackgroundCuesStatus;
  /**
   * Called once, synchronously, when the session is disposed (frees the one-workout slot, A2).
   * `settled` resolves (never rejects) once the `SessionDisposed` deliveries and the sound release
   * have landed: the next session prepares the shared cue outputs only after it (ADR-006 D7, M1).
   */
  readonly onDispose: (settled: Promise<void>) => void;
}

/** The events into the book; a stale completion (catch-up) opens no log sheet (S3-19). */
const recordAll = (
  book: SetLogBook,
  events: readonly WorkoutEvent[],
  rules: SetLogRules,
  now: Instant,
): SetLogBook =>
  events.reduce(
    (current, event) =>
      recordEvent(current, event, rules, !isStaleEvent(event, { now }, STALE_CUE_THRESHOLD)),
    book,
  );

const lifecycleEvent = (type: SessionLifecycleEvent['type'], at: Instant): SessionEvent =>
  Object.freeze({ type, at });

/**
 * **Factory** of a started workout session (S3-11, S3-15, ADR-006 §T2): applies `start` at
 * `clock.now()`, starts the display ticker and watches the app state. The session is the
 * observable store of the player; every command and tick goes through the engine at
 * `clock.now()`, its events go to the session's event bus (**Observer**) and to the set-log book,
 * then a new snapshot is offered to listeners. Background: ticker stopped, `SessionBackgrounded`;
 * return: `advanceTo(now)` (catch-up events are stale, so no cue replays), then
 * `SessionForegrounded` and the ticker again while the workout still runs.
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
  };
  const listeners = new Set<() => void>();
  let state = engine.idle(input.timeline);
  let book = EMPTY_SET_LOG_BOOK;
  let record: SessionRecord | null = null;
  let delivery: Promise<void> = Promise.resolve();
  let stopTicker: Unsubscribe | null = null;
  let disposed = false;

  const saver = createSessionSaver({
    recorder: dependencies.sessionRecorder,
    logger,
    onChange: () => refresh(clock.now()),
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
      notices: input.notices,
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

  const refresh = (now: Instant): void => {
    const next = snapshotAt(now);
    if (sameSnapshot(current, next)) return;
    current = next;
    [...listeners].forEach((listener) => listener());
  };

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
    book = recordAll(book, transition.events, rules, now);
    if (record === null) {
      record = recordOf({
        routine: input.routine,
        state,
        registry,
        book,
        newId: () => dependencies.idGenerator.next(),
      });
    }
    publish([...transition.events, ...after], now);
    if (record !== null) {
      stopTicking();
      saver.save(record);
    }
    refresh(now);
  };

  const tick = (): void => {
    const now = clock.now();
    absorb(engine.advanceTo(state, now), now);
  };

  // Only called while stopped: at start and on return from the background.
  const startTicking = (): void => {
    stopTicker = ticker.start(tick);
  };

  const onAppState = (appState: AppLifecycleState): void => {
    const now = clock.now();
    if (appState === 'background') {
      stopTicking();
      publish([lifecycleEvent('SessionBackgrounded', now)], now);
      return;
    }
    const transition = engine.advanceTo(state, now);
    const running = transition.state.phase.name !== 'finished';
    absorb(transition, now, running ? [lifecycleEvent('SessionForegrounded', now)] : []);
    if (running) startTicking();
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
      absorb(applied.value, now);
      return ok(current);
    },
    logSet(stepIndex: number, values: SetLogValues) {
      const replaced = replaceSetLogValues(book, stepIndex, values);
      if (!replaced.ok) return replaced;
      book = replaced.value;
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
      delivery = delivery
        .then(() => dependencies.audioCuePlayer.release())
        .then(
          (released) => {
            if (!released.ok) {
              logger.warn('The workout sounds could not be released.', {
                code: released.error.code,
              });
            }
          },
          (error: unknown) => {
            logger.error('The workout sounds could not be released.', { cause: String(error) });
          },
        );
      input.onDispose(delivery);
    },
  };

  session.dispatch({ type: 'start' });
  startTicking();
  const unsubscribeLifecycle = dependencies.appLifecycle.subscribe(onAppState);
  return Object.freeze(session);
}
