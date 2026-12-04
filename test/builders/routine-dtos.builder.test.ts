import { toSeconds } from '@shared/domain/duration';

import { blockIdOf } from './routine-ids';

import {
  aRepsPreviewStep,
  aRestPreviewStep,
  aRoutineCheck,
  aRoutineExercise,
  aRoutineListItem,
  aRoutinePreview,
  aTimedPreviewStep,
  anEstimate,
  anExerciseReference,
  draftIssues,
} from './routine-dtos.builder';

describe('routine DTO builders', () => {
  describe('anExerciseReference', () => {
    it('builds an active built-in "Pushups" that tracks reps by default', () => {
      expect(anExerciseReference().build()).toEqual({
        id: 'exercise-pushup',
        name: 'Pushups',
        isCustom: false,
        isArchived: false,
        trackedMetrics: ['reps'],
      });
    });

    it('overrides id, name, metrics and flags, returning frozen values', () => {
      const reference = anExerciseReference()
        .withId('plank')
        .named('Plank')
        .tracking('time')
        .custom()
        .archived()
        .build();

      expect(reference).toEqual({
        id: 'plank',
        name: 'Plank',
        isCustom: true,
        isArchived: true,
        trackedMetrics: ['time'],
      });
      expect(Object.isFrozen(reference)).toBe(true);
    });
  });

  describe('aRoutineExercise', () => {
    it('is an available exercise from its reference, or an unknown id', () => {
      expect(aRoutineExercise().build()).toMatchObject({ status: 'available', name: 'Pushups' });
      expect(aRoutineExercise().from(anExerciseReference().named('Dip')).build()).toMatchObject({
        name: 'Dip',
      });
      expect(aRoutineExercise().unknown('ghost').build()).toEqual({
        status: 'unknown',
        id: 'ghost',
      });
    });
  });

  describe('anEstimate', () => {
    it('is the demo estimate by default: 468 s total, 360 s exact, 108 s for 3 rep-based sets', () => {
      const estimate = anEstimate().build();

      expect(toSeconds(estimate.total)).toBe(468);
      expect(toSeconds(estimate.exact)).toBe(360);
      expect(toSeconds(estimate.estimated)).toBe(108);
      expect(estimate.repBasedStepCount).toBe(3);
    });

    it('derives the total from the exact and estimated parts', () => {
      const estimate = anEstimate()
        .seconds({ exact: 230, estimated: 0, repBasedStepCount: 0 })
        .build();

      expect(toSeconds(estimate.total)).toBe(230);
    });
  });

  describe('draftIssues', () => {
    it('produces real domain issues (with domain messages) for a routine with an empty block', () => {
      expect(draftIssues()).toEqual([
        expect.objectContaining({
          code: 'routines.emptyBlock',
          path: [0],
          message: expect.stringMatching(/\S/),
        }),
      ]);
    });
  });

  describe('aRoutineCheck', () => {
    it('is ready with the demo estimate and no exercises by default', () => {
      const check = aRoutineCheck().build();

      expect(check.status).toBe('ready');
      expect(check.exercises.size).toBe(0);
    });

    it('is a draft with issues and carries resolved exercises', () => {
      const pushups = aRoutineExercise().build();

      const check = aRoutineCheck().draft().withExercises(pushups).build();

      expect(check).toMatchObject({ status: 'draft', issues: draftIssues() });
      expect(check.exercises.get(anExerciseReference().build().id)).toEqual(pushups);
    });

    it('keys unknown exercises by their id', () => {
      const check = aRoutineCheck()
        .withExercises(aRoutineExercise().unknown('ghost').build())
        .build();

      expect([...check.exercises.keys()]).toEqual(['ghost']);
    });
  });

  describe('preview steps', () => {
    it('builds a numbered timed work step with its exercise', () => {
      const step = aTimedPreviewStep({ number: 1, seconds: 40 });

      expect(step).toMatchObject({
        kind: 'work-timed',
        number: 1,
        set: { number: 1, of: 1 },
        rounds: [],
      });
      expect(step.kind === 'work-timed' && toSeconds(step.duration)).toBe(40);
      expect(step).toMatchObject({ exercise: { status: 'available', name: 'Pushups' } });
    });

    it('builds a reps work step ("until done" with null reps) and a rest', () => {
      expect(aRepsPreviewStep({ number: 2, reps: 12 })).toMatchObject({
        kind: 'work-reps',
        reps: 12,
      });
      expect(aRepsPreviewStep({ number: 2, reps: null })).toMatchObject({ reps: null });
      expect(
        aRestPreviewStep({ number: 3, seconds: 90, restOrigin: 'betweenRounds' }),
      ).toMatchObject({
        kind: 'rest',
        restOrigin: 'betweenRounds',
        restStepId: null,
      });
    });

    it('adds rounds and the exercise when given', () => {
      const rounds = [{ blockId: blockIdOf('circuit'), number: 2, of: 3 }];

      const step = aRepsPreviewStep({
        number: 4,
        reps: 12,
        rounds,
        exercise: anExerciseReference().named('Squats'),
      });

      expect(step).toMatchObject({ rounds, exercise: { name: 'Squats' } });
    });
  });

  describe('aRoutinePreview', () => {
    it('is ready with the demo estimate and the given steps', () => {
      const steps = [aTimedPreviewStep({ number: 1, seconds: 40 })];

      expect(
        aRoutinePreview()
          .withSteps(...steps)
          .build(),
      ).toMatchObject({ status: 'ready', steps });
    });

    it('is a draft with issues', () => {
      expect(aRoutinePreview().draft().build()).toEqual({ status: 'draft', issues: draftIssues() });
    });
  });

  describe('aRoutineListItem', () => {
    it('builds a ready "Demo circuit" row with 2 exercises by default', () => {
      const item = aRoutineListItem().build();

      expect(item).toMatchObject({
        name: 'Demo circuit',
        exerciseCount: 2,
        readiness: { status: 'ready' },
      });
      expect(aRoutineListItem().build().id).not.toBe(item.id);
    });

    it('overrides id, name, count, updatedAt and status', () => {
      const item = aRoutineListItem()
        .withId('r-1')
        .named('')
        .withExerciseCount(0)
        .updatedAt(1_000)
        .draft(3)
        .build();

      expect(item).toEqual({
        id: 'r-1',
        name: '',
        exerciseCount: 0,
        updatedAt: 1_000,
        readiness: { status: 'draft', problemCount: 3 },
      });
    });
  });
});
