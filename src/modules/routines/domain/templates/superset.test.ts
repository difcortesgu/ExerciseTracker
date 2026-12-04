import { durationConstant, toSeconds } from '@shared/domain/duration';
import { aRoutineWithOnly, aSlot } from '@test/builders/template.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { flattenRoutine } from '../flatten-routine';
import type { Block } from '../routine';
import { createRoutineNodeFactory } from '../routine-node-factory';
import { validateRoutine } from '../validate-routine';

import { SUPERSET_DEFAULTS, SUPERSET_TEMPLATE } from './superset';

const factory = () => createRoutineNodeFactory(sequentialNodeIds('t'));
const stepsOf = (block: Block) => flattenRoutine(unwrap(validateRoutine(aRoutineWithOnly(block))));
const values = { exercises: [aSlot('row'), aSlot('press')], ...SUPERSET_DEFAULTS };

describe('Superset template (S2-08)', () => {
  it('describes itself with the defaults: 3 rounds, 10 reps, 90 s between rounds, 2+ exercises', () => {
    expect(SUPERSET_TEMPLATE).toMatchObject({ key: 'superset', name: 'Superset' });
    expect(SUPERSET_TEMPLATE.description).toMatch(/\S/);
    expect(SUPERSET_TEMPLATE.fields.map(({ key }) => key)).toEqual([
      'exercises',
      'rounds',
      'reps',
      'restBetweenRounds',
    ]);
    expect(SUPERSET_TEMPLATE.fields[0]).toMatchObject({
      minimum: 2,
      maximum: null,
      withRepsTarget: false,
    });
    expect(SUPERSET_DEFAULTS).toMatchObject({ rounds: 3, reps: 10 });
    expect(toSeconds(SUPERSET_DEFAULTS.restBetweenRounds)).toBe(90);
  });

  it('creates a "Superset" block: 3 rounds, 90 s between rounds, one 10-rep set per exercise', () => {
    const block = unwrap(SUPERSET_TEMPLATE.create(factory(), values));

    expect(block).toMatchObject({ label: 'Superset', repeat: 3 });
    expect(toSeconds(block.restBetweenRounds)).toBe(90);
    expect(block.children).toEqual([
      expect.objectContaining({
        exerciseId: 'row',
        mode: 'reps',
        sets: [{ target: { reps: 10 }, restAfter: durationConstant(0) }],
      }),
      expect.objectContaining({ exerciseId: 'press', mode: 'reps' }),
    ]);
  });

  it('plays 8 steps with two exercises', () => {
    expect(stepsOf(unwrap(SUPERSET_TEMPLATE.create(factory(), values)))).toHaveLength(8);
  });

  it('reports every invalid parameter at once', () => {
    const error = unwrapErr(
      SUPERSET_TEMPLATE.create(factory(), { exercises: [aSlot('row')], rounds: 0, reps: 0 }),
    );

    expect(error.issues.map(({ code, field }) => [code, field])).toEqual([
      ['routines.templateTooFewExercises', 'exercises'],
      ['routines.templateWholeNumberRequired', 'rounds'],
      ['routines.templateWholeNumberRequired', 'reps'],
      ['routines.templateValueMissing', 'restBetweenRounds'],
    ]);
  });
});
