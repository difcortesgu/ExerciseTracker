import type { PhaseName, StepTiming } from '../../domain/engine-state';
import type { PlayerCommandType } from '../../domain/player-commands';
import type { StepPosition } from '../../domain/position';
import type { CompletedSetLogEntry, SetLogEntry } from '../../domain/set-log-book';
import type { PlayedStep, TimelineStep } from '../../domain/timeline';

import type { SessionRecord } from '../../domain/session-record';

import type { BackgroundCuesStatus } from './background-cues';
import type { SessionSaveState } from './session-save-state';

/**
 * What the player shows at one moment (S3-11, S3-17 to S3-20; MVVM): every value is computed by
 * the session from the engine at `clock.now()`; presentation only formats it (no time math, no
 * step logic, no engine rules). A new snapshot object is created only when something changed, so
 * it works with `useSyncExternalStore`.
 */
export interface WorkoutSnapshot {
  readonly routineName: string;
  readonly phase: PhaseName;
  /** The step running or paused; `null` when idle or finished. */
  readonly current: TimelineStep | null;
  /** "Next: …"; `null` on the last step ("Last step") and when finished. */
  readonly next: PlayedStep | null;
  readonly timing: StepTiming;
  /** `null` during the lead-in countdown and when finished. */
  readonly position: StepPosition | null;
  /** 0–1 (S3-08). */
  readonly progress: number;
  /** Enabled controls; everything else is shown disabled (S3-18). */
  readonly allowedCommands: ReadonlySet<PlayerCommandType>;
  /** The log sheet to show over the player (S3-19), or `null`. */
  readonly logSheet: CompletedSetLogEntry | null;
  /** Every set log so far with what is needed to show and edit it (summary, S3-20). */
  readonly setLogs: readonly SetLogEntry[];
  /** Present once the workout is finished (completed or ended): what is saved (S4-06). */
  readonly record: SessionRecord | null;
  /** Saving the record (S4-08); `null` until the workout finished. */
  readonly save: SessionSaveState | null;
  /** Whether lock-screen notifications cue this workout (S4-13); `off` shows the Settings hint. */
  readonly backgroundCues: BackgroundCuesStatus;
  /** Non-blocking hints, e.g. "Voice cues unavailable on this phone" (S3-17). */
  readonly notices: readonly WorkoutNotice[];
}

/** The book's entries (`domain/set-log-book.ts`), re-exported for the player and the summary. */
export type { CompletedSetLogEntry, SetLogEntry };

/**
 * `voiceUnavailable`: no voice for the cue language; `soundUnavailable`: beeps could not load;
 * `lockScreenCuesRanOut`: the scheduled notifications ended before the return (window, Q8);
 * `progressNotSaved`: the journal could not be written, so a killed app cannot resume (S4-09).
 */
export type WorkoutNotice =
  'voiceUnavailable' | 'soundUnavailable' | 'lockScreenCuesRanOut' | 'progressNotSaved';
