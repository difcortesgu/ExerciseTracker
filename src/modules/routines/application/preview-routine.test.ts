import { domainError } from '@shared/domain/domain-error';
import { toSeconds } from '@shared/domain/duration';
import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { anExerciseReference } from '@test/builders/routine-dtos.builder';
import { blockIdOf } from '@test/builders/routine-ids';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { RecordingLogger } from '@test/fakes/recording-logger';
import { unwrap } from '@test/support/unwrap';

import { updateBlock } from '../domain/routine-edits';

import { createPreviewRoutine } from './preview-routine';

const PUSHUPS = anExerciseReference().withId(DEMO_EXERCISES.pushups).named('Pushups').build();
const SQUAT = anExerciseReference().withId(DEMO_EXERCISES.squats).named('Bodyweight Squat').build();

function setUp(lookup = new FakeExerciseReferences([PUSHUPS, SQUAT])) {
  const logger = new RecordingLogger();
  return {
    logger,
    previewRoutine: createPreviewRoutine({
      getExerciseReferences: lookup.getExerciseReferences,
      logger,
    }),
  };
}

describe('createPreviewRoutine (S2-13, S2-23)', () => {
  it('previews a Ready routine: about 7 min 48 s in the 11 numbered steps of demo 3', async () => {
    const { previewRoutine } = setUp();

    const preview = unwrap(await previewRoutine(aDemoRoutine()));

    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    expect(toSeconds(preview.estimate.total)).toBe(468);
    expect(
      preview.steps.map((step) =>
        step.kind === 'rest' ? `rest ${step.restOrigin}` : step.exercise.name,
      ),
    ).toEqual([
      'Pushups',
      'rest standalone',
      'Bodyweight Squat',
      'rest betweenRounds',
      'Pushups',
      'rest standalone',
      'Bodyweight Squat',
      'rest betweenRounds',
      'Pushups',
      'rest standalone',
      'Bodyweight Squat',
    ]);
  });

  it('shows the issues of a Draft and no steps (A7)', async () => {
    const { previewRoutine } = setUp(new FakeExerciseReferences([PUSHUPS]));

    expect(unwrap(await previewRoutine(aDemoRoutine()))).toEqual({
      status: 'draft',
      issues: [expect.objectContaining({ code: 'routines.unknownExercise' })],
    });
  });

  it('reflects an unsaved edit immediately', async () => {
    const { previewRoutine } = setUp();
    const edited = unwrap(updateBlock(aDemoRoutine(), blockIdOf('circuit'), { repeat: 1 }));

    const preview = unwrap(await previewRoutine(edited));

    expect(preview.status === 'ready' && preview.steps).toHaveLength(3);
  });

  it('returns and logs an exercises failure', async () => {
    const error = domainError(
      'exercises.seedFailed',
      'The exercise library could not be prepared.',
    );
    const { previewRoutine, logger } = setUp(new FakeExerciseReferences().failWith(error));

    expect(await previewRoutine(aDemoRoutine())).toEqual({ ok: false, error });
    expect(logger.entriesAt('warn')).toHaveLength(1);
  });
});
