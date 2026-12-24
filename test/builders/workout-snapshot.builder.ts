import type { WorkoutRecord } from '@modules/workout/application/session/workout-record';
import type {
  CompletedSetLogEntry,
  SetLogEntry,
  WorkoutNotice,
  WorkoutSnapshot,
} from '@modules/workout/application/session/workout-snapshot';
import type { FinishReason, PhaseName, StepTiming } from '@modules/workout/domain/engine-state';
import type { PlayerCommandType } from '@modules/workout/domain/player-commands';
import type { StepPosition } from '@modules/workout/domain/position';
import type { PlayedStep, TimelineStep } from '@modules/workout/domain/timeline';
import { addDuration, instantFromEpochMilliseconds } from '@shared/domain/instant';

import { unwrap } from '../support/unwrap';

import { seconds } from './builder-support';
import { aDemoRoutine } from './demo-routine';
import { aDemoTimeline, aRound } from './timeline.builder';

/**
 * Builders of the session's `WorkoutSnapshot` (S3-11) and `WorkoutRecord` (S3-20) for player
 * screen tests (the snapshot is a DTO the session computes; here every field is arranged). Default:
 * the demo's first Pushups set running, 40 s left, "Step 1 of 11 · Round 1/3", next "Rest 20 s".
 */

const RUNNING_COMMANDS: readonly PlayerCommandType[] = ['pause', 'skip', 'back', 'end'];
const DEMO_STEPS = aDemoTimeline().steps;
/** 2026-01-01T00:00:00.000Z, the `FakeClock` default. */
const STARTED_AT = unwrap(instantFromEpochMilliseconds(1_767_225_600_000));

const demoStep = (index: number): TimelineStep => {
  const step = DEMO_STEPS[index];
  if (step === undefined) throw new Error(`The demo timeline has no step ${index}.`);
  return step;
};

const playedDemoStep = (index: number): PlayedStep => {
  const step = demoStep(index);
  if (step.kind === 'countdown') throw new Error('The countdown is not a played step.');
  return step;
};

/** A finished workout of the demo routine (no set logs unless given). */
export const aWorkoutRecord = (
  options: {
    readonly finishReason?: FinishReason;
    readonly totalSeconds?: number;
    readonly setLogs?: WorkoutRecord['setLogs'];
  } = {},
): WorkoutRecord => {
  const total = seconds(options.totalSeconds ?? 480);
  return Object.freeze({
    routine: aDemoRoutine(),
    startedAt: STARTED_AT,
    finishedAt: addDuration(STARTED_AT, total),
    finishReason: options.finishReason ?? 'completed',
    totals: Object.freeze({
      total,
      work: seconds(300),
      rest: seconds(170),
      paused: seconds(10),
    }),
    setLogs: Object.freeze([...(options.setLogs ?? [])]),
    commandLog: Object.freeze([]),
  });
};

export class WorkoutSnapshotBuilder {
  constructor(private readonly fields: WorkoutSnapshot) {}

  private with(changes: Partial<WorkoutSnapshot>): WorkoutSnapshotBuilder {
    return new WorkoutSnapshotBuilder({ ...this.fields, ...changes });
  }

  /** The demo timeline's step `index` running (current, next), without changing timing. */
  atDemoStep(index: number): WorkoutSnapshotBuilder {
    const next = index + 1 < DEMO_STEPS.length ? playedDemoStep(index + 1) : null;
    return this.with({ current: demoStep(index), next });
  }

  inPhase(phase: PhaseName): WorkoutSnapshotBuilder {
    return this.with({ phase });
  }

  withCurrent(current: TimelineStep | null): WorkoutSnapshotBuilder {
    return this.with({ current });
  }

  withNext(next: PlayedStep | null): WorkoutSnapshotBuilder {
    return this.with({ next });
  }

  withTiming(timing: StepTiming): WorkoutSnapshotBuilder {
    return this.with({ timing });
  }

  /** A timed step with `remainingSeconds` of `totalSeconds` left. */
  withRemaining(remainingSeconds: number, totalSeconds: number): WorkoutSnapshotBuilder {
    return this.withTiming({
      mode: 'countdown',
      remaining: seconds(remainingSeconds),
      elapsed: seconds(totalSeconds - remainingSeconds),
      total: seconds(totalSeconds),
    });
  }

  /** A rep-based step running for `elapsedSeconds`. */
  withElapsed(elapsedSeconds: number): WorkoutSnapshotBuilder {
    return this.withTiming({ mode: 'elapsed', elapsed: seconds(elapsedSeconds) });
  }

  withPosition(position: StepPosition | null): WorkoutSnapshotBuilder {
    return this.with({ position });
  }

  withProgress(progress: number): WorkoutSnapshotBuilder {
    return this.with({ progress });
  }

  allowing(...commands: readonly PlayerCommandType[]): WorkoutSnapshotBuilder {
    return this.with({ allowedCommands: new Set(commands) });
  }

  withLogSheet(logSheet: CompletedSetLogEntry | null): WorkoutSnapshotBuilder {
    return this.with({ logSheet });
  }

  withSetLogs(...setLogs: readonly SetLogEntry[]): WorkoutSnapshotBuilder {
    return this.with({ setLogs: Object.freeze(setLogs) });
  }

  withNotices(...notices: readonly WorkoutNotice[]): WorkoutSnapshotBuilder {
    return this.with({ notices: Object.freeze(notices) });
  }

  /** Finished with `record`: no current step, no controls, progress as recorded. */
  finished(record: WorkoutRecord = aWorkoutRecord()): WorkoutSnapshotBuilder {
    return this.with({
      phase: 'finished',
      current: null,
      next: null,
      timing: { mode: 'none' },
      position: null,
      progress: record.finishReason === 'completed' ? 1 : this.fields.progress,
      allowedCommands: new Set(),
      logSheet: null,
      record,
    });
  }

  build(): WorkoutSnapshot {
    return Object.freeze({ ...this.fields });
  }
}

export const aWorkoutSnapshot = (): WorkoutSnapshotBuilder =>
  new WorkoutSnapshotBuilder({
    routineName: 'Demo circuit',
    phase: 'work',
    current: demoStep(1),
    next: playedDemoStep(2),
    timing: {
      mode: 'countdown',
      remaining: seconds(40),
      elapsed: seconds(0),
      total: seconds(40),
    },
    position: Object.freeze({
      number: 1,
      of: 11,
      rounds: Object.freeze([aRound('circuit', 1, 3)]),
      set: null,
    }),
    progress: 0,
    allowedCommands: new Set(RUNNING_COMMANDS),
    logSheet: null,
    setLogs: Object.freeze([]),
    record: null,
    notices: Object.freeze([]),
  });
