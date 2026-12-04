import { durationConstant, toSeconds } from '@shared/domain/duration';
import { aRoutineWithOnly, aSlot } from '@test/builders/template.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { estimateDuration } from '../duration-estimate';
import { flattenRoutine } from '../flatten-routine';
import type { Block } from '../routine';
import { createRoutineNodeFactory } from '../routine-node-factory';
import { validateRoutine } from '../validate-routine';

import { TABATA_DEFAULTS, TABATA_TEMPLATE } from './tabata';

const factory = () => createRoutineNodeFactory(sequentialNodeIds('t'));
const defaults = { exercise: [aSlot('burpee')], ...TABATA_DEFAULTS };
const stepsOf = (block: Block) => flattenRoutine(unwrap(validateRoutine(aRoutineWithOnly(block))));

describe('Tabata template (S2-08)', () => {
  it('describes itself and its fields with the defaults: 8 rounds, 20 s work, 10 s rest', () => {
    expect(TABATA_TEMPLATE).toMatchObject({ key: 'tabata', name: 'Tabata' });
    expect(TABATA_TEMPLATE.description).toMatch(/\S/);
    expect(TABATA_TEMPLATE.fields.map(({ key }) => key)).toEqual([
      'exercise',
      'rounds',
      'work',
      'rest',
    ]);
    expect(TABATA_DEFAULTS.rounds).toBe(8);
    expect(toSeconds(TABATA_DEFAULTS.work)).toBe(20);
    expect(toSeconds(TABATA_DEFAULTS.rest)).toBe(10);
  });

  it('creates a "Tabata" block of 8 rounds, 10 s between rounds, one timed 20 s set', () => {
    const block = unwrap(TABATA_TEMPLATE.create(factory(), defaults));

    expect(block).toMatchObject({ kind: 'block', label: 'Tabata', repeat: 8 });
    expect(toSeconds(block.restBetweenRounds)).toBe(10);
    expect(block.children).toEqual([
      expect.objectContaining({
        kind: 'exercise',
        exerciseId: 'burpee',
        mode: 'timed',
        sets: [{ target: { duration: durationConstant(20) }, restAfter: durationConstant(0) }],
      }),
    ]);
  });

  it('plays 15 steps lasting 3 min 50 s with the defaults (A8)', () => {
    const steps = stepsOf(unwrap(TABATA_TEMPLATE.create(factory(), defaults)));

    expect(steps).toHaveLength(15);
    expect(toSeconds(estimateDuration(steps).total)).toBe(230);
  });

  it('uses the given rounds and durations', () => {
    const block = unwrap(
      TABATA_TEMPLATE.create(factory(), {
        ...defaults,
        rounds: 4,
        work: durationConstant(30),
        rest: durationConstant(15),
      }),
    );

    expect(block.repeat).toBe(4);
    expect(toSeconds(block.restBetweenRounds)).toBe(15);
  });

  it('has no reps target: a reps value on the exercise is ignored, not rejected', () => {
    const block = unwrap(
      TABATA_TEMPLATE.create(factory(), { ...defaults, exercise: [aSlot('burpee', 0)] }),
    );

    expect(block.children).toEqual([expect.objectContaining({ kind: 'exercise', mode: 'timed' })]);
  });

  it('reports every invalid parameter at once', () => {
    const error = unwrapErr(
      TABATA_TEMPLATE.create(factory(), {
        exercise: [],
        rounds: 0,
        work: durationConstant(0),
        rest: durationConstant(10),
      }),
    );

    expect(error.issues.map(({ field }) => field)).toEqual(['exercise', 'rounds', 'work']);
  });
});
