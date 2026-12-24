import { useState, type ReactElement } from 'react';

import type { UnitPreferences } from '@modules/settings';
import type { Result } from '@shared/domain/result';

import type { LogSetError } from '../application/workout-errors';
import type {
  CompletedSetLogEntry,
  WorkoutSnapshot,
} from '../application/session/workout-snapshot';
import type { SetLogValues } from '../domain/set-log';

import { PlayerLogSheet } from './player-log-sheet';
import { setDetail, setTitle, summaryTotals } from './player-texts';
import { WorkoutSummaryView, type SummarySet } from './workout-summary-view';

const COMPLETED = 'Completed';
const ENDED_EARLY = 'Ended early';
const HISTORY_NOTE = 'Workouts are saved to your history from the next update';

export interface WorkoutSummaryProps {
  /** A finished snapshot: `record` is present. */
  readonly snapshot: WorkoutSnapshot;
  readonly units: UnitPreferences;
  readonly onSave: (stepIndex: number, values: SetLogValues) => Result<unknown, LogSetError>;
  readonly onDone: () => void;
}

/**
 * Summary of the finished workout (S3-20): totals and sets from the snapshot's record, a tap on a
 * logged set edits it with the same sheet and validation as during the workout. Skipped sets are
 * shown but have nothing to edit.
 */
export function WorkoutSummary({
  snapshot,
  units,
  onSave,
  onDone,
}: WorkoutSummaryProps): ReactElement | null {
  const [editing, setEditing] = useState<number | null>(null);
  const { record } = snapshot;
  if (record === null) return null;

  const editedEntry = snapshot.setLogs.find(
    (entry): entry is CompletedSetLogEntry =>
      entry.stepIndex === editing && entry.log.status === 'completed',
  );
  if (editedEntry !== undefined) {
    return (
      <PlayerLogSheet
        key={editedEntry.stepIndex}
        entry={editedEntry}
        units={units}
        onSave={onSave}
        onSaved={() => setEditing(null)}
        onClose={() => setEditing(null)}
      />
    );
  }

  const sets: readonly SummarySet[] = snapshot.setLogs.map((entry) => ({
    key: String(entry.stepIndex),
    title: setTitle(entry),
    detail: setDetail(entry, units),
    skipped: entry.log.status === 'skipped',
  }));
  const edit = (key: string) => {
    const entry = snapshot.setLogs.find((candidate) => String(candidate.stepIndex) === key);
    if (entry?.log.status === 'completed') setEditing(entry.stepIndex);
  };

  return (
    <WorkoutSummaryView
      routineName={snapshot.routineName}
      outcome={record.endReason === 'completed' ? COMPLETED : ENDED_EARLY}
      totals={summaryTotals(record.durations)}
      sets={sets}
      note={HISTORY_NOTE}
      onEditSet={edit}
      onDone={onDone}
    />
  );
}
