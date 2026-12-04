import * as fc from 'fast-check';

import { characterCount } from '@shared/domain/display-text';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { anyRoutine } from '@test/builders/routine-draft.arbitrary';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import { sequentialNodeIds } from '@test/fakes/sequential-node-ids';

import type { Routine, RoutineNode } from './routine';
import { copyRoutine, suggestCopyName } from './routine-copy';
import { locateNodes } from './routine-iterator';
import { validateRoutine } from './validate-routine';

const idsOf = (routine: Routine): readonly string[] => [
  routine.id,
  ...locateNodes(routine).map(({ node }) => node.id),
];

/** The tree without ids: equal shapes ⇔ mapping the copy's ids back gives an equal tree. */
function shapeOf(node: RoutineNode): unknown {
  const { id: _id, ...rest } = node;
  return node.kind === 'block' ? { ...rest, children: node.children.map(shapeOf) } : rest;
}

/** Everything but the ids and the name, which a copy changes. */
const contentOf = (routine: Routine) => ({ notes: routine.notes, root: shapeOf(routine.root) });

describe('copyRoutine (S2-09)', () => {
  it('gives the copy a new routine id, a new id for every node and the given name', () => {
    const original = aDemoRoutine();

    const copy = copyRoutine(original, sequentialNodeIds('copy'), 'Demo circuit (copy)');

    expect(copy.name).toBe('Demo circuit (copy)');
    expect(copy.notes).toBe(original.notes);
    idsOf(copy).forEach((id) => expect(idsOf(original)).not.toContain(id));
    expect(new Set(idsOf(copy)).size).toBe(idsOf(copy).length);
  });

  it('keeps everything else: order, rounds, sets, targets, rests and exercise references', () => {
    const original = aDemoRoutine();

    const copy = copyRoutine(original, sequentialNodeIds('copy'), original.name);

    expect(contentOf(copy)).toEqual(contentOf(original));
  });

  it('copies a draft as an equal draft (never validates or repairs)', () => {
    const draft = aRoutine().named('').with(aBlock().repeat(0).withNoChildren()).build();

    const copy = copyRoutine(draft, sequentialNodeIds('copy'), '');

    expect(contentOf(copy)).toEqual(contentOf(draft));
    expect(validateRoutine(copy).ok).toBe(false);
  });

  it('returns frozen routines', () => {
    expect(Object.isFrozen(copyRoutine(aDemoRoutine(), sequentialNodeIds('c'), 'x'))).toBe(true);
  });

  it('shares no id with the original and maps back to an equal tree (property)', () => {
    fc.assert(
      fc.property(anyRoutine(), (original) => {
        const copy = copyRoutine(original, sequentialNodeIds('copy'), original.name);

        expect(idsOf(copy).some((id) => idsOf(original).includes(id))).toBe(false);
        expect(contentOf(copy)).toEqual(contentOf(original));
      }),
    );
  });
});

describe('suggestCopyName (S2-09, T6)', () => {
  it('appends "(copy)" when that name is free', () => {
    expect(suggestCopyName('Demo circuit', ['Demo circuit'])).toBe('Demo circuit (copy)');
  });

  it('uses the first free number from 2 upwards, comparing names ignoring case and spacing', () => {
    expect(
      suggestCopyName('Demo circuit', [
        'demo CIRCUIT (copy)',
        ' Demo  circuit (copy 2) ',
        'Demo circuit (copy 4)',
      ]),
    ).toBe('Demo circuit (copy 3)');
  });

  it('ignores case by lower-casing, so "ß" and "SS" stay different names', () => {
    expect(suggestCopyName('Straße', ['STRASSE (copy)'])).toBe('Straße (copy)');
  });

  it('normalises the base name first', () => {
    expect(suggestCopyName('  Demo   circuit ', [])).toBe('Demo circuit (copy)');
  });

  it('stays within 80 characters by shortening the base', () => {
    const suggestion = suggestCopyName('a'.repeat(80), []);

    expect(suggestion).toBe(`${'a'.repeat(73)} (copy)`);
    expect(characterCount(suggestion)).toBe(80);
  });

  it('names the copy of an unnamed routine "(copy)"', () => {
    expect(suggestCopyName('  ', [])).toBe('(copy)');
  });
});
