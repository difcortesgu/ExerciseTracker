import type { Routine } from '@modules/routines';
import type { Instant } from '@shared/domain/instant';

import type { FinishReason } from '../../domain/engine-state';
import type { CommandLog } from '../../domain/player-commands';
import type { SetLog } from '../../domain/set-log';
import type { WorkoutTotals } from '../../domain/workout-totals';

/**
 * A finished workout (S3-11, S3-20): what the summary shows, kept in memory only this sprint (Q3).
 * Shaped like PLAN §3 Session (+ its set logs and command log) so Sprint 4 saves it as is.
 */
export interface WorkoutRecord {
  /** The routine as played (snapshot). */
  readonly routine: Routine;
  readonly startedAt: Instant;
  /** For a workout that finished in the background: the last step's end, not the return (S3-15). */
  readonly finishedAt: Instant;
  readonly finishReason: FinishReason;
  readonly totals: WorkoutTotals;
  /** One per work step that completed or was skipped, in timeline order. */
  readonly setLogs: readonly SetLog[];
  readonly commandLog: CommandLog;
}
