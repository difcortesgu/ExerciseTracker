import * as fc from 'fast-check';

import { durationConstant, toSeconds } from '@shared/domain/duration';
import { ok } from '@shared/domain/result';
import { aRoutineWithOnly, aSlot } from '@test/builders/template.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import { updateBlock } from './routine-edits';
import { locateNodes } from './routine-iterator';
import { createRoutineNodeFactory } from './routine-node-factory';
import {
  BUILT_IN_TEMPLATES,
  createTemplateRegistry,
  defaultTemplateValues,
  previewTemplate,
  type RoutineTemplate,
  type TemplateField,
  type TemplateValue,
  type TemplateValues,
} from './routine-templates';
import { TABATA_TEMPLATE } from './templates/tabata';
import { validateRoutine } from './validate-routine';

const factory = () => createRoutineNodeFactory(sequentialNodeIds('t'));

const aTemplate = (
  key: string,
  create: RoutineTemplate['create'] = TABATA_TEMPLATE.create,
): RoutineTemplate => ({
  key,
  name: key,
  description: `${key} template`,
  fields: [],
  create,
});

describe('BUILT_IN_TEMPLATES', () => {
  it('lists Tabata, EMOM, Superset and Pyramid, in that order', () => {
    expect(BUILT_IN_TEMPLATES.map(({ key }) => key)).toEqual([
      'tabata',
      'emom',
      'superset',
      'pyramid',
    ]);
    expect(Object.isFrozen(BUILT_IN_TEMPLATES)).toBe(true);
  });
});

describe('createTemplateRegistry (Registry)', () => {
  it('lists the templates in registration order and finds them by key', () => {
    const extra = aTemplate('ladder');
    const registry = createTemplateRegistry([...BUILT_IN_TEMPLATES, extra]);

    expect(registry.list().map(({ key }) => key)).toEqual([
      'tabata',
      'emom',
      'superset',
      'pyramid',
      'ladder',
    ]);
    expect(registry.find('ladder')).toBe(extra);
    expect(registry.find('missing')).toBeNull();
    expect(Object.isFrozen(registry.list())).toBe(true);
  });

  it('throws a programmer error for duplicate keys', () => {
    expect(() => createTemplateRegistry([aTemplate('same'), aTemplate('same')])).toThrow(/same/);
  });
});

describe('defaultTemplateValues', () => {
  it('gives every field its default and every exercise field an empty list', () => {
    expect(defaultTemplateValues(TABATA_TEMPLATE)).toEqual({
      exercise: [],
      rounds: 8,
      work: durationConstant(20),
      rest: durationConstant(10),
    });
  });

  it('covers toggles', () => {
    const pyramid = BUILT_IN_TEMPLATES.find(({ key }) => key === 'pyramid');

    expect(pyramid && defaultTemplateValues(pyramid)).toMatchObject({ backAgain: false });
  });
});

describe('previewTemplate', () => {
  it('estimates the resulting block with the shared flatten: default Tabata lasts 3 min 50 s', () => {
    const estimate = unwrap(
      previewTemplate(TABATA_TEMPLATE, {
        ...defaultTemplateValues(TABATA_TEMPLATE),
        exercise: [aSlot('a')],
      }),
    );

    expect(toSeconds(estimate.total)).toBe(230);
  });

  it('returns the parameter issues instead of an estimate', () => {
    expect(
      unwrapErr(previewTemplate(TABATA_TEMPLATE, defaultTemplateValues(TABATA_TEMPLATE))).issues,
    ).toEqual([
      expect.objectContaining({ code: 'routines.templateTooFewExercises', field: 'exercise' }),
    ]);
  });

  it('treats a template that builds an invalid block as a programmer error', () => {
    const broken = aTemplate('broken', (nodes) => ok(nodes.block()));

    expect(() => previewTemplate(broken, {})).toThrow(/broken/);
  });
});

describe('template blocks are ordinary blocks (decision Q3)', () => {
  it('can be renamed like any block', () => {
    const block = unwrap(
      TABATA_TEMPLATE.create(factory(), {
        ...defaultTemplateValues(TABATA_TEMPLATE),
        exercise: [aSlot('a')],
      }),
    );

    const renamed = unwrap(updateBlock(aRoutineWithOnly(block), block.id, { label: 'Finisher' }));

    expect(renamed.root.children[0]).toMatchObject({ label: 'Finisher', repeat: 8 });
  });
});

/** Any value its field accepts (cross-field rules such as the pyramid's ends may still fail). */
const anyValueFor = (field: TemplateField): fc.Arbitrary<TemplateValue> => {
  switch (field.kind) {
    case 'wholeNumber':
      return fc.integer({ min: field.minimum, max: field.minimum + 20 });
    case 'duration':
      return fc.integer({ min: 1, max: 600 }).map(durationConstant);
    case 'toggle':
      return fc.boolean();
    case 'exercises':
      return fc
        .array(
          fc.record({
            id: fc.constantFrom('a', 'b', 'c'),
            reps: fc.option(fc.integer({ min: 1, max: 30 }), { nil: undefined }),
          }),
          { minLength: field.minimum, maxLength: field.maximum ?? field.minimum + 3 },
        )
        .map((slots) =>
          slots.map(({ id, reps }) => aSlot(id, field.withRepsTarget ? reps : undefined)),
        );
  }
};

const anyValuesFor = (template: RoutineTemplate): fc.Arbitrary<TemplateValues> =>
  fc.record(Object.fromEntries(template.fields.map((field) => [field.key, anyValueFor(field)])));

describe('built-in templates (property)', () => {
  it.each(BUILT_IN_TEMPLATES.map((template) => [template.key, template] as const))(
    '%s: valid parameters give a block that validates with unique ids when inserted',
    (_key, template) => {
      fc.assert(
        fc.property(anyValuesFor(template), (values) => {
          const result = template.create(factory(), values);
          const routine = result.ok ? aRoutineWithOnly(result.value) : null;
          const ids = routine === null ? [] : locateNodes(routine).map(({ node }) => node.id);

          expect(
            result.ok ||
              result.error.issues.every(({ code }) => code === 'routines.templateSameEnds'),
          ).toBe(true);
          expect(routine === null || validateRoutine(routine).ok).toBe(true);
          expect(new Set(ids).size).toBe(ids.length);
        }),
      );
    },
  );

  it('never creates a node for invalid parameters', () => {
    let created = 0;
    const counting = createRoutineNodeFactory(() => {
      created += 1;
      return `n-${created}`;
    });

    BUILT_IN_TEMPLATES.forEach((template) => template.create(counting, {}));

    expect(created).toBe(0);
  });
});
