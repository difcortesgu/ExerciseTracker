import type { ReactElement } from 'react';

import type { UnitPreferences } from '@modules/settings';
import type { SessionId } from '@shared/domain/ids';

import type { SessionSaveState } from '../application/session/session-save-state';
import type { WorkoutSnapshot } from '../application/session/workout-snapshot';

import { setDetail, setTitle, summaryTotals } from './player-texts';
import { WorkoutSummaryView, type SummarySave, type SummarySet } from './workout-summary-view';

const COMPLETED = 'Completed';
const ENDED_EARLY = 'Ended early';

/** What to tell about the save; a workout without a save state yet reads as being saved. */
function saveText(save: SessionSaveState | null): SummarySave {
  switch (save?.status) {
    case 'saved':
      return { status: 'saved', text: 'Saved to your history' };
    case 'failed':
      return { status: 'failed', text: 'This workout could not be saved.' };
    default:
      return { status: 'saving', text: 'Saving to your history' };
  }
}

export interface WorkoutSummaryProps {
  /** A finished snapshot: `record` is present. */
  readonly snapshot: WorkoutSnapshot;
  readonly units: UnitPreferences;
  /** `WorkoutSession.retrySave`. */
  readonly onRetry: () => void;
  /** Opens the saved session in the History (only offered once saved). */
  readonly onViewHistory: (sessionId: SessionId) => void;
  readonly onDone: () => void;
}

/**
 * Summary of the finished workout (S3-20, S4-20): totals and sets from the snapshot's record, how
 * saving to the history went (Retry on failure) and, once saved, a link to the session in the
 * History, where sets are corrected through `UpdateSetLog` (workout never imports history, so the
 * saved record is edited there, not here).
 */
export function WorkoutSummary({
  snapshot,
  units,
  onRetry,
  onViewHistory,
  onDone,
}: WorkoutSummaryProps): ReactElement | null {
  const { record, save } = snapshot;
  if (record === null) return null;

  const sets: readonly SummarySet[] = snapshot.setLogs.map((entry) => ({
    key: String(entry.stepIndex),
    title: setTitle(entry),
    detail: setDetail(entry, units),
    skipped: entry.log.status === 'skipped',
  }));

  return (
    <WorkoutSummaryView
      routineName={snapshot.routineName}
      outcome={record.endReason === 'completed' ? COMPLETED : ENDED_EARLY}
      totals={summaryTotals(record.durations)}
      sets={sets}
      save={saveText(save)}
      onRetry={onRetry}
      onViewHistory={() => (save?.status === 'saved' ? onViewHistory(save.sessionId) : undefined)}
      onDone={onDone}
    />
  );
}
