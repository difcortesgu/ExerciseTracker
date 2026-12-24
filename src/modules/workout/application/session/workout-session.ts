import type { AppLifecycle } from '@shared/application/app-lifecycle';
import type { Clock } from '@shared/application/clock';
import type { IdGenerator } from '@shared/application/id-generator';
import type { Logger } from '@shared/application/logger';
import type { Unsubscribe } from '@shared/application/subscription';
import type { Result } from '@shared/domain/result';

import type { CommandNotAllowedError, PlayerCommand } from '../../domain/player-commands';
import type { SetLogValues } from '../../domain/set-log';
import type { PrefillStrategy } from '../../domain/set-log-prefill';
import type { StepKindRegistry } from '../../domain/step-kind';
import type { TimerEngine } from '../../domain/timer-engine';

import type { AudioCuePlayer } from '../ports/audio-cue-player';
import type { JournalStore } from '../ports/journal-store';
import type { SessionRecorder } from '../ports/session-recorder';
import type { SpeechSynthesizer } from '../ports/speech-synthesizer';
import type { Ticker } from '../ports/ticker';
import type { WorkoutEventSubscriber } from '../cues/workout-event-bus';
import type { LogSetError } from '../workout-errors';
import type { WorkoutSnapshot } from './workout-snapshot';

/**
 * One active workout (S3-11, S3-15, ADR-006 §T2): an application object created per workout by
 * `StartWorkout`, held by the player's view model for as long as the player screen lives (A2),
 * never a global. It is the observable store presentation subscribes to with
 * `useSyncExternalStore(session.subscribe, session.snapshot)`; no Zustand.
 *
 * Behaviour (implemented by `createWorkoutSession` in `create-workout-session.ts`):
 * - every command and every tick: `engine.apply` / `engine.advanceTo` at `clock.now()`, events
 *   published on the session's event bus, set logs created / prefilled from `StepCompleted`
 *   (`DEFAULT_PREFILL_CHAIN`), a new snapshot, listeners notified;
 * - app goes to the background (`AppLifecycle`): ticker stopped, `SessionBackgrounded` published,
 *   no notification; back to active: `advanceTo(now)` (catch-up events are stale, so no cue is
 *   replayed; ADR-006 §T6), `SessionForegrounded`, ticker restarted if not finished;
 * - finished: ticker stopped, `record` (a `SessionRecord`, S4-06) set; `logSet` still works
 *   (editing on the summary, S3-20).
 */
export interface WorkoutSession {
  /** The current snapshot; the same object until something changes. */
  snapshot(): WorkoutSnapshot;
  /** `listener` is called after each change (read `snapshot()` then). */
  subscribe(listener: () => void): Unsubscribe;
  /** Applies a player command at `clock.now()` (S3-07, S3-18). */
  dispatch(command: PlayerCommand): Result<WorkoutSnapshot, CommandNotAllowedError>;
  /** Validates and stores the values of a step's set log (S3-10, S3-19, S3-20); `err` keeps the old log. */
  logSet(stepIndex: number, values: SetLogValues): Result<WorkoutSnapshot, LogSetError>;
  /** Closes the log sheet; the set keeps its prefilled or saved values (Q6). */
  closeLogSheet(): void;
  /** After `save.status === 'failed'`: saves the record again (S4-08); otherwise does nothing. */
  retrySave(): void;
  /**
   * Leaves the player: stops the ticker and lifecycle subscription, publishes `SessionDisposed`
   * (keep-awake released), releases the sounds, frees the one-workout slot. Idempotent.
   */
  dispose(): void;
}

/** Everything a session needs; injected by the composition root through `StartWorkout`. */
export interface WorkoutSessionDependencies {
  readonly clock: Clock;
  readonly ticker: Ticker;
  readonly appLifecycle: AppLifecycle;
  readonly engine: TimerEngine;
  readonly registry: StepKindRegistry;
  readonly prefillChain: readonly PrefillStrategy[];
  readonly cueSubscribers: readonly WorkoutEventSubscriber[];
  /** Prepared at start and released at dispose; a failure becomes a `soundUnavailable` notice. */
  readonly audioCuePlayer: AudioCuePlayer;
  /** Availability checked at start; unavailable becomes a `voiceUnavailable` notice. */
  readonly speechSynthesizer: SpeechSynthesizer;
  readonly logger: Logger;
  /** The id of the session record (S4-06). */
  readonly idGenerator: IdGenerator;
  /** Saves the finished workout (S4-08; bound to history's `RecordSession`). */
  readonly sessionRecorder: SessionRecorder;
  /** The journal of the workout in progress (S4-09), written synchronously per command. */
  readonly journal: JournalStore;
}
