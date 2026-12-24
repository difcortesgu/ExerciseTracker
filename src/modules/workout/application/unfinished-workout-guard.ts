import { err, ok, type Result } from '@shared/domain/result';

import type { JournalStorageError, JournalStore } from './ports/journal-store';
import { unfinishedWorkout, type UnfinishedWorkoutError } from './workout-errors';

/**
 * **Guard** of `StartWorkout` and `StartQuickWorkout` (R2): never drop an unfinished workout
 * implicitly. Any stored journal, even a corrupt one (only `DiscardWorkout` removes it), refuses
 * the start with `workout.unfinishedWorkout`, so `JournalStore.begin` never overwrites it; a
 * journal that cannot be read is passed on.
 */
export function checkNoUnfinishedWorkout(
  journal: JournalStore,
): Result<void, UnfinishedWorkoutError | JournalStorageError> {
  const loaded = journal.load();
  if (loaded.ok) return loaded.value === null ? ok(undefined) : err(unfinishedWorkout());
  return loaded.error.code === 'workout.journalCorrupt'
    ? err(unfinishedWorkout())
    : err(loaded.error);
}
