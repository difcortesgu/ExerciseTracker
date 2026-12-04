import { durationConstant, toSeconds } from '@shared/domain/duration';
import { aRoutineWithOnly, aSlot } from '@test/builders/template.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { estimateDuration } from '../duration-estimate';
import { flattenRoutine } from '../flatten-routine';
import type { Block } from '../routine';
import { createRoutineNodeFactory } from '../routine-node-factory';
import { validateRoutine } from '../validate-routine';

import { PYRAMID_DEFAULTS, PYRAMID_TEMPLATE } from './pyramid';

const factory = () => createRoutineNodeFactory(sequentialNodeIds('t'));
const defaults = { exercise: [aSlot('squat')], ...PYRAMID_DEFAULTS };
const repsOf = (block: Block) =>
  block.children.flatMap((child) =>
    child.kind === 'exercise' ? child.sets.map(({ target }) => target.reps) : [],
  );

describe('Pyramid template (S2-08)', () => {
  it('describes itself with the defaults: 12 down to 6, step 2, 60 s rest after each set', () => {
    expect(PYRAMID_TEMPLATE).toMatchObject({ key: 'pyramid', name: 'Pyramid' });
    expect(PYRAMID_TEMPLATE.description).toMatch(/\S/);
    expect(PYRAMID_TEMPLATE.fields.map(({ key }) => key)).toEqual([
      'exercise',
      'from',
      'to',
      'step',
      'restAfter',
      'backAgain',
    ]);
    expect(PYRAMID_DEFAULTS).toMatchObject({ from: 12, to: 6, step: 2, backAgain: false });
    expect(toSeconds(PYRAMID_DEFAULTS.restAfter)).toBe(60);
  });

  it('creates a "Pyramid" block of 1 round with one reps step: sets 12, 10, 8, 6, 60 s rest after each', () => {
    const block = unwrap(PYRAMID_TEMPLATE.create(factory(), defaults));

    expect(block).toMatchObject({ label: 'Pyramid', repeat: 1 });
    expect(block.children).toEqual([
      expect.objectContaining({ exerciseId: 'squat', mode: 'reps' }),
    ]);
    expect(repsOf(block)).toEqual([12, 10, 8, 6]);
    expect(
      block.children.flatMap((child) =>
        child.kind === 'exercise' ? child.sets.map(({ restAfter }) => toSeconds(restAfter)) : [],
      ),
    ).toEqual([60, 60, 60, 60]);
  });

  it('goes back again: 12, 10, 8, 6, 8, 10, 12', () => {
    expect(
      repsOf(unwrap(PYRAMID_TEMPLATE.create(factory(), { ...defaults, backAgain: true }))),
    ).toEqual([12, 10, 8, 6, 8, 10, 12]);
  });

  it('climbs from 6 to 12', () => {
    expect(
      repsOf(unwrap(PYRAMID_TEMPLATE.create(factory(), { ...defaults, from: 6, to: 12 }))),
    ).toEqual([6, 8, 10, 12]);
  });

  it('always ends at "to", even when the step does not divide the range', () => {
    expect(repsOf(unwrap(PYRAMID_TEMPLATE.create(factory(), { ...defaults, to: 5 })))).toEqual([
      12, 10, 8, 6, 5,
    ]);
  });

  it('validates and estimates like any block', () => {
    const block = unwrap(PYRAMID_TEMPLATE.create(factory(), defaults));
    const steps = flattenRoutine(unwrap(validateRoutine(aRoutineWithOnly(block))));

    expect(steps).toHaveLength(7);
    expect(toSeconds(estimateDuration(steps).total)).toBe(3 * 60 + 36 * 3);
  });

  it('rejects equal ends with routines.templateSameEnds', () => {
    expect(unwrapErr(PYRAMID_TEMPLATE.create(factory(), { ...defaults, to: 12 })).issues).toEqual([
      expect.objectContaining({ code: 'routines.templateSameEnds', field: 'to' }),
    ]);
  });

  it('reports every invalid parameter at once', () => {
    const error = unwrapErr(
      PYRAMID_TEMPLATE.create(factory(), {
        exercise: [],
        from: 0,
        to: 6,
        step: 0,
        restAfter: durationConstant(0),
        backAgain: false,
      }),
    );

    expect(error.issues.map(({ field }) => field)).toEqual([
      'exercise',
      'from',
      'step',
      'restAfter',
    ]);
  });
});
