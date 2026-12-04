import { domainError } from '@shared/domain/domain-error';
import { toSeconds } from '@shared/domain/duration';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap } from '@test/support/unwrap';

import { createCheckRoutine } from './check-routine';

const PUSHUPS = anExerciseReference().withId(DEMO_EXERCISES.pushups).build();
const SQUAT = anExerciseReference().withId(DEMO_EXERCISES.squats).build();

function setUp(lookup = new FakeExerciseReferences([PUSHUPS, SQUAT])) {
  const logger = new RecordingLogger();
  return {
    lookup,
    logger,
    checkRoutine: createCheckRoutine({
      getExerciseReferences: lookup.getExerciseReferences,
      logger,
    }),
  };
}

describe('createCheckRoutine (S2-13)', () => {
  it('answers Ready with the estimate and the resolved exercises', async () => {
    const { checkRoutine } = setUp();

    const check = unwrap(await checkRoutine(aDemoRoutine()));

    expect(check.status).toBe('ready');
    expect(check.status === 'ready' && toSeconds(check.estimate.total)).toBe(468);
    expect([...check.exercises.keys()]).toEqual([PUSHUPS.id, SQUAT.id]);
  });

  it('answers Draft with every issue, an archived exercise not being one (decision Q2)', async () => {
    const { checkRoutine } = setUp(
      new FakeExerciseReferences([
        PUSHUPS,
        anExerciseReference().withId(DEMO_EXERCISES.squats).archived().build(),
      ]),
    );
    const routine = { ...aDemoRoutine(), name: '' };

    const check = unwrap(await checkRoutine(routine));

    expect(check.status === 'draft' && check.issues.map(({ code }) => code)).toEqual([
      'routines.emptyName',
    ]);
  });

  it('checks an unsaved routine being edited without writing anything', async () => {
    const { checkRoutine } = setUp();

    const check = unwrap(await checkRoutine(aRoutine().with(aBlock().withNoChildren()).build()));

    expect(check).toMatchObject({ status: 'draft', issues: [{ code: 'routines.emptyBlock' }] });
  });

  it('returns and logs an exercises failure', async () => {
    const error = domainError('exercises.storageFailed', 'The exercise library could not be read.');
    const { checkRoutine, logger } = setUp(new FakeExerciseReferences().failWith(error));

    expect(await checkRoutine(aDemoRoutine())).toEqual({ ok: false, error });
    expect(logger.entriesAt('warn')).toEqual([
      expect.objectContaining({
        context: expect.objectContaining({ code: 'exercises.storageFailed' }),
      }),
    ]);
  });
});
