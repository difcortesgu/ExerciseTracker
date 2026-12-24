import type { ExerciseReference } from '@modules/exercises/application/exercise-dtos';
import {
  createSessionChanges,
  type SessionChanged,
} from '@modules/history/application/session-changes';
import type { SessionRecord } from '@modules/workout/domain/session-record';

import { anExerciseReference } from '../builders/routine-dtos.builder';
import { FakeExerciseReferences } from '../fakes/fake-exercise-references';
import { InMemorySessionRepository } from '../fakes/in-memory-session-repository';
import { RecordingLogger } from '../fakes/recording-logger';

/** The exercise of the default `aSessionRecord` logs ("Bodyweight Squat", reps and weight). */
export const SQUAT_REFERENCE: ExerciseReference = anExerciseReference()
  .withId('bodyweight-squat')
  .named('Bodyweight Squat')
  .tracking('weight', 'reps')
  .build();

/**
 * What the history use cases run on in their tests (S4-14): the in-memory repository with
 * `records`, a recording logger, the real `SessionChanges` subject with every published event
 * collected, and stubbed exercise references (`SQUAT_REFERENCE` by default).
 */
export function aHistoryFixture(
  records: readonly SessionRecord[] = [],
  references: readonly ExerciseReference[] = [SQUAT_REFERENCE],
) {
  const repository = new InMemorySessionRepository(records);
  const logger = new RecordingLogger();
  const changes = createSessionChanges(logger);
  const published: SessionChanged[] = [];
  changes.subscribe((event) => published.push(event));
  const exercises = new FakeExerciseReferences(references);
  return {
    repository,
    logger,
    changes,
    published,
    exercises,
    getExerciseReferences: exercises.getExerciseReferences,
  };
}
