import { domainError } from '@shared/domain/domain-error';
import { toSeconds } from '@shared/domain/duration';
import { instantFromEpochMilliseconds } from '@shared/domain/instant';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { aBlock, anExerciseStep, aRoutine } from '@test/builders/routine.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { InMemoryRoutineStore } from '@test/fakes/in-memory-routine-store';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap } from '@test/support/unwrap';

import type { Routine } from '../domain/routine';

import { createListRoutines } from './list-routines';

const at = (epochMilliseconds: number) => unwrap(instantFromEpochMilliseconds(epochMilliseconds));
const REFERENCES = [
  anExerciseReference().withId(DEMO_EXERCISES.pushups).build(),
  anExerciseReference().withId(DEMO_EXERCISES.squats).build(),
];

const draft = aRoutine()
  .withId('draft')
  .named('')
  .with(aBlock().withNoChildren(), anExerciseStep().forExercise('ghost'))
  .build();

function setUp(
  stored: readonly [Routine, number][],
  lookup = new FakeExerciseReferences(REFERENCES),
) {
  const store = new InMemoryRoutineStore(
    stored.map(([routine, time]) => ({ routine, updatedAt: at(time) })),
  );
  const logger = new RecordingLogger();
  return {
    store,
    lookup,
    logger,
    listRoutines: createListRoutines({
      reader: store,
      getExerciseReferences: lookup.getExerciseReferences,
      logger,
    }),
  };
}

describe('createListRoutines (S2-11, A4)', () => {
  it('lists every routine newest first, ties ordered by id', async () => {
    const { listRoutines } = setUp([
      [aRoutine().withId('b').build(), 1],
      [aRoutine().withId('c').build(), 3],
      [aRoutine().withId('a').build(), 1],
    ]);

    expect(unwrap(await listRoutines()).map(({ id }) => id)).toEqual(['c', 'a', 'b']);
  });

  it('gives a Ready routine its estimate and exercise count', async () => {
    const { listRoutines } = setUp([[aDemoRoutine(), 5]]);

    const [item] = unwrap(await listRoutines());

    expect(item).toMatchObject({
      id: 'demo',
      name: 'Demo circuit',
      exerciseCount: 2,
      updatedAt: at(5),
    });
    expect(item?.readiness.status === 'ready' && toSeconds(item.readiness.estimate.total)).toBe(
      468,
    );
  });

  it('gives a Draft its number of problems and keeps an empty name as stored', async () => {
    const { listRoutines } = setUp([[draft, 5]]);

    expect(unwrap(await listRoutines())).toEqual([
      {
        id: 'draft',
        name: '',
        readiness: { status: 'draft', problemCount: 3 },
        exerciseCount: 1,
        updatedAt: at(5),
      },
    ]);
  });

  it('resolves the exercises of all routines with one lookup', async () => {
    const { listRoutines, lookup } = setUp([
      [aDemoRoutine(), 1],
      [draft, 2],
    ]);

    await listRoutines();

    expect(lookup.calls).toHaveLength(1);
    expect(new Set(lookup.calls[0])).toEqual(
      new Set([DEMO_EXERCISES.pushups, DEMO_EXERCISES.squats, 'ghost']),
    );
  });

  it('lists nothing when there are no routines', async () => {
    expect(await setUp([]).listRoutines()).toEqual({ ok: true, value: [] });
  });

  it('returns and logs a storage failure', async () => {
    const { listRoutines, store, logger } = setUp([[aDemoRoutine(), 1]]);
    store.failWith('disk');

    expect(await listRoutines()).toMatchObject({
      ok: false,
      error: { code: 'routines.storageFailed' },
    });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });

  it('returns an exercises failure', async () => {
    const error = domainError('exercises.storageFailed', 'The exercise library could not be read.');
    const { listRoutines } = setUp(
      [[aDemoRoutine(), 1]],
      new FakeExerciseReferences().failWith(error),
    );

    expect(await listRoutines()).toEqual({ ok: false, error });
  });
});
