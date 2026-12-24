import type { LoggedField, SessionRecord, SetLog } from '@modules/workout';
import type { Duration } from '@shared/domain/duration';
import type { ExerciseId, SessionId } from '@shared/domain/ids';
import type { Instant } from '@shared/domain/instant';

/** One row of the History list (S4-14, S4-16). */
export interface SessionSummary {
  readonly id: SessionId;
  /** `null` for a quick workout (the screen shows "Quick workout"). */
  readonly routineName: string | null;
  readonly startedAt: Instant;
  readonly totalDuration: Duration;
  /** Completed set logs (skipped ones are not counted). */
  readonly setCount: number;
  /** `endReason === 'ended'` ("Ended early" badge, Q1). */
  readonly endedEarly: boolean;
}

/** Keyset cursor: the last row of the previous page. */
export interface SessionCursor {
  readonly startedAt: Instant;
  readonly id: SessionId;
}

/** `after: null` = the first page; `limit` defaults to `HISTORY_PAGE_SIZE` in `ListSessions`. */
export interface SessionPageRequest {
  readonly after: SessionCursor | null;
  readonly limit: number;
}

export interface SessionPage {
  readonly items: readonly SessionSummary[];
  /** `null` when this was the last page. */
  readonly next: SessionCursor | null;
}

/** A session for the detail screen (S4-14, S4-17), its logs grouped for display. */
export interface SessionDetail {
  readonly session: SessionRecord;
  readonly groups: readonly SessionExerciseGroup[];
}

/** Consecutive logs of one exercise (a superset alternates groups), in played order. */
export interface SessionExerciseGroup {
  readonly exerciseId: ExerciseId;
  /** The exercise's current name; an archived (deleted) exercise still has one. */
  readonly exerciseName: string;
  readonly isArchived: boolean;
  /** Editable fields (`loggedFieldsOf(trackedMetrics)`, same as S3-10). */
  readonly fields: readonly LoggedField[];
  readonly logs: readonly SetLog[];
}
