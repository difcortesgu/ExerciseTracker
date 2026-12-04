import { domainError } from '@shared/domain/domain-error';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { exerciseIdOf } from '@test/builders/exercise.builder';

import { FakeExerciseReferences } from './fake-exercise-references';

const PUSHUPS = anExerciseReference().withId('pushups').named('Pushups').build();
const DIP = anExerciseReference().withId('dip').named('Dip').archived().build();

describe('FakeExerciseReferences (stub of the exercises GetExerciseReferences use case)', () => {
  it('answers the known references among the requested ids, archived included', async () => {
    const fake = new FakeExerciseReferences([PUSHUPS, DIP]);

    const result = await fake.getExerciseReferences([exerciseIdOf('dip'), exerciseIdOf('ghost')]);

    expect(result).toEqual({ ok: true, value: new Map([[DIP.id, DIP]]) });
  });

  it('records the ids requested by every call', async () => {
    const fake = new FakeExerciseReferences([PUSHUPS]);

    await fake.getExerciseReferences([PUSHUPS.id, PUSHUPS.id]);
    await fake.getExerciseReferences([]);

    expect(fake.calls).toEqual([[PUSHUPS.id, PUSHUPS.id], []]);
  });

  it('fails with the arranged error', async () => {
    const error = domainError('exercises.storageFailed', 'The exercise library could not be read.');

    const result = await new FakeExerciseReferences().failWith(error).getExerciseReferences([]);

    expect(result).toEqual({ ok: false, error });
  });

  it('adds references after creation (e.g. a newly created custom exercise)', async () => {
    const fake = new FakeExerciseReferences().add(PUSHUPS);

    expect(await fake.getExerciseReferences([PUSHUPS.id])).toEqual({
      ok: true,
      value: new Map([[PUSHUPS.id, PUSHUPS]]),
    });
  });
});
