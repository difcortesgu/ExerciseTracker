import { aDemoRoutine, DEMO_EXERCISES } from '@test/builders/demo-routine';
import { exerciseIdOf } from '@test/builders/exercise.builder';
import { aBlock, anExerciseStep, aRoutine } from '@test/builders/routine.builder';

import { checkReadiness } from './routine-readiness';

const known = (...ids: readonly string[]) => new Set(ids.map(exerciseIdOf));
const DEMO_KNOWN = known(DEMO_EXERCISES.pushups, DEMO_EXERCISES.squats);

describe('checkReadiness (S2-13)', () => {
  it('is ready when the routine validates and every exercise is known', () => {
    const routine = aDemoRoutine();

    expect(checkReadiness(routine, DEMO_KNOWN)).toEqual({ status: 'ready', routine });
  });

  it('reports each step whose exercise is unknown, at the step path, with the domain message', () => {
    const routine = aRoutine()
      .with(
        anExerciseStep().forExercise('ghost'),
        aBlock().with(anExerciseStep().forExercise('ghost')),
      )
      .build();

    expect(checkReadiness(routine, known())).toEqual({
      status: 'draft',
      issues: [
        {
          code: 'routines.unknownExercise',
          message: 'This exercise no longer exists. Choose another one.',
          details: { exerciseId: 'ghost' },
          path: [0],
        },
        expect.objectContaining({ code: 'routines.unknownExercise', path: [1, 0] }),
      ],
    });
  });

  it('lists the validation issues first, then the unknown exercises', () => {
    const routine = aRoutine().named('').with(anExerciseStep().forExercise('ghost')).build();

    const readiness = checkReadiness(routine, known());

    expect(readiness.status === 'draft' && readiness.issues.map(({ code }) => code)).toEqual([
      'routines.emptyName',
      'routines.unknownExercise',
    ]);
  });

  it('treats any id in the known set as existing (archived exercises are known, decision Q2)', () => {
    const routine = aRoutine().with(anExerciseStep().forExercise('archived-dip')).build();

    expect(checkReadiness(routine, known('archived-dip')).status).toBe('ready');
  });

  it('returns frozen results', () => {
    const readiness = checkReadiness(
      aRoutine().with(anExerciseStep().forExercise('ghost')).build(),
      known(),
    );

    expect(Object.isFrozen(readiness)).toBe(true);
    expect(readiness.status === 'draft' && Object.isFrozen(readiness.issues)).toBe(true);
  });
});
