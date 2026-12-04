import type { Exercise } from '@modules/exercises/domain/exercise';
import { domainError } from '@shared/domain/domain-error';
import type { ExerciseId } from '@shared/domain/ids';
import { aBuiltInExercise, aCustomExercise, exerciseIdOf } from '@test/builders/exercise.builder';
import { InMemoryExerciseStore } from '@test/fakes/in-memory-exercise-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { EnsureLibrarySeededStub } from '@test/fakes/stub-ensure-library-seeded';
import { unwrap } from '@test/support/unwrap';

import type { ExerciseReader, FindExerciseOptions } from './exercise-repository';
import { createGetExerciseReferences } from './get-exercise-references';

const squat = aBuiltInExercise().withId('squat').named('Barbell Squat').build();
const deleted = aCustomExercise()
  .withId('deleted')
  .named('Old Plank')
  .with({ trackedMetrics: ['time'] })
  .archived()
  .build();

/** Counts `findById` calls on top of the in-memory store (S2-12: each distinct id read once). */
class CountingReader implements ExerciseReader {
  readonly lookups: { id: ExerciseId; options: FindExerciseOptions | undefined }[] = [];

  constructor(private readonly store: InMemoryExerciseStore) {}

  listActiveSummaries = () => this.store.listActiveSummaries();
  findActiveByNameKey: ExerciseReader['findActiveByNameKey'] = (key, excluding) =>
    this.store.findActiveByNameKey(key, excluding);
  listActivePhotoFileNames = () => this.store.listActivePhotoFileNames();

  findById(id: ExerciseId, options?: FindExerciseOptions) {
    this.lookups.push({ id, options });
    return this.store.findById(id, options);
  }
}

function setUp(exercises: readonly Exercise[] = [squat, deleted]) {
  const store = new InMemoryExerciseStore({ exercises });
  const reader = new CountingReader(store);
  const seeding = new EnsureLibrarySeededStub();
  const logger = new RecordingLogger();
  const getExerciseReferences = createGetExerciseReferences({
    ensureLibrarySeeded: seeding.ensure,
    reader,
    logger,
  });
  return { store, reader, seeding, logger, getExerciseReferences };
}

describe('createGetExerciseReferences (S2-12, ADR-005 §5)', () => {
  it('resolves names, tracked metrics and flags, archived exercises included', async () => {
    const { getExerciseReferences } = setUp();

    const references = unwrap(await getExerciseReferences([squat.id, deleted.id]));

    expect(references).toEqual(
      new Map([
        [
          squat.id,
          {
            id: 'squat',
            name: 'Barbell Squat',
            isCustom: false,
            isArchived: false,
            trackedMetrics: ['weight', 'reps'],
          },
        ],
        [
          deleted.id,
          {
            id: 'deleted',
            name: 'Old Plank',
            isCustom: true,
            isArchived: true,
            trackedMetrics: ['time'],
          },
        ],
      ]),
    );
  });

  it('leaves out ids that do not exist at all', async () => {
    const references = unwrap(
      await setUp().getExerciseReferences([exerciseIdOf('ghost'), squat.id]),
    );

    expect([...references.keys()]).toEqual([squat.id]);
  });

  it('reads each distinct id once, with archived exercises included', async () => {
    const { getExerciseReferences, reader } = setUp();

    await getExerciseReferences([squat.id, squat.id, deleted.id, squat.id]);

    expect(reader.lookups).toEqual([
      { id: squat.id, options: { includeArchived: true } },
      { id: deleted.id, options: { includeArchived: true } },
    ]);
  });

  it('waits for the library to be seeded and returns a seeding failure unchanged', async () => {
    const { getExerciseReferences, seeding, reader } = setUp();
    const failure = domainError(
      'exercises.seedFailed',
      'The exercise library could not be prepared.',
    );
    seeding.failWith(failure);

    expect(await getExerciseReferences([squat.id])).toEqual({ ok: false, error: failure });
    expect(seeding.calls).toBe(1);
    expect(reader.lookups).toEqual([]);
  });

  it('returns and logs a storage failure', async () => {
    const { getExerciseReferences, store, logger } = setUp();
    store.failWith(new Error('disk I/O error'));

    expect(await getExerciseReferences([squat.id])).toMatchObject({
      ok: false,
      error: { code: 'exercises.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('answers an empty map for no ids', async () => {
    expect(await setUp().getExerciseReferences([])).toEqual({ ok: true, value: new Map() });
  });
});
