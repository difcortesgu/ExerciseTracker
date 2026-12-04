import { durationConstant, toSeconds } from '@shared/domain/duration';
import { aRoutineWithOnly, aSlot } from '@test/builders/template.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { estimateDuration } from '../duration-estimate';
import { flattenRoutine } from '../flatten-routine';
import type { Block, ExerciseStep } from '../routine';
import { createRoutineNodeFactory } from '../routine-node-factory';
import { validateRoutine } from '../validate-routine';

import { EMOM_DEFAULTS, EMOM_TEMPLATE } from './emom';

const factory = () => createRoutineNodeFactory(sequentialNodeIds('t'));
const stepsOf = (block: Block) => flattenRoutine(unwrap(validateRoutine(aRoutineWithOnly(block))));
const stepsIn = (block: Block): readonly ExerciseStep[] =>
  block.children.filter((child): child is ExerciseStep => child.kind === 'exercise');

describe('EMOM template (S2-08, A9)', () => {
  it('describes itself with the defaults: 10 rounds of a 60 s interval, reps per exercise', () => {
    expect(EMOM_TEMPLATE).toMatchObject({ key: 'emom', name: 'EMOM' });
    expect(EMOM_TEMPLATE.description).toMatch(/\S/);
    expect(EMOM_TEMPLATE.fields).toEqual([
      expect.objectContaining({
        key: 'exercises',
        kind: 'exercises',
        minimum: 1,
        maximum: null,
        withRepsTarget: true,
      }),
      expect.objectContaining({ key: 'rounds', defaultValue: 10 }),
      expect.objectContaining({ key: 'interval', defaultValue: durationConstant(60) }),
    ]);
    expect(EMOM_DEFAULTS.rounds).toBe(10);
    expect(toSeconds(EMOM_DEFAULTS.interval)).toBe(60);
  });

  it('creates an "EMOM" block of 10 rounds without rest, one timed step per exercise with its reps', () => {
    const block = unwrap(
      EMOM_TEMPLATE.create(factory(), {
        exercises: [aSlot('swing', 15), aSlot('pushup')],
        ...EMOM_DEFAULTS,
      }),
    );

    expect(block).toMatchObject({ label: 'EMOM', repeat: 10 });
    expect(toSeconds(block.restBetweenRounds)).toBe(0);
    expect(
      stepsIn(block).map(({ exerciseId, mode, sets }) => ({ exerciseId, mode, sets })),
    ).toEqual([
      {
        exerciseId: 'swing',
        mode: 'timed',
        sets: [
          { target: { reps: 15, duration: durationConstant(60) }, restAfter: durationConstant(0) },
        ],
      },
      {
        exerciseId: 'pushup',
        mode: 'timed',
        sets: [{ target: { duration: durationConstant(60) }, restAfter: durationConstant(0) }],
      },
    ]);
  });

  it('lasts exactly 10 min with one exercise', () => {
    const block = unwrap(
      EMOM_TEMPLATE.create(factory(), { exercises: [aSlot('swing', 15)], ...EMOM_DEFAULTS }),
    );

    expect(toSeconds(estimateDuration(stepsOf(block)).total)).toBe(600);
  });

  it('reports every invalid parameter at once', () => {
    const error = unwrapErr(
      EMOM_TEMPLATE.create(factory(), {
        exercises: [aSlot('a', 0)],
        rounds: 1.5,
        interval: durationConstant(0),
      }),
    );

    expect(error.issues.map(({ code }) => code)).toEqual([
      'routines.templateRepsInvalid',
      'routines.templateWholeNumberRequired',
      'routines.templateDurationRequired',
    ]);
  });
});
