import { anEditFixture } from '@test/builders/edit-fixture';
import { blockIdOf, exerciseStepIdOf, restStepIdOf } from '@test/builders/routine-ids';
import { aBlock, aRestStep, aRoutine } from '@test/builders/routine.builder';
import { unwrap, unwrapErr } from '@test/support/unwrap';

import type { Block, Routine, RoutineNode } from './routine';
import {
  listMoveDestinations,
  moveNode,
  moveNodeDown,
  moveNodeInto,
  moveNodeUp,
} from './routine-edits';
import { locateNode } from './routine-iterator';

const nodeById = (routine: Routine, raw: string): RoutineNode | undefined =>
  locateNode(routine, blockIdOf(raw))?.node;

const blockById = (routine: Routine, raw: string): Block => {
  const node = nodeById(routine, raw);
  if (node?.kind !== 'block') throw new Error(`No block ${raw}`);
  return node;
};

const childIds = (block: Block): readonly string[] => block.children.map(({ id }) => id);

const ROOT = blockIdOf('root');

describe('moveNode (the one reorder rule, Q4)', () => {
  it('places the node at the index counted after taking it out', () => {
    const fixture = anEditFixture();

    expect(
      childIds(
        unwrap(moveNode(fixture, restStepIdOf('cooldown'), { parentId: ROOT, index: 0 })).root,
      ),
    ).toEqual(['cooldown', 'pushups', 'rest', 'circuit']);
    expect(
      childIds(
        unwrap(moveNode(fixture, exerciseStepIdOf('pushups'), { parentId: ROOT, index: 2 })).root,
      ),
    ).toEqual(['rest', 'circuit', 'pushups', 'cooldown']);
  });

  it('treats an index past the end as last', () => {
    const edited = unwrap(
      moveNode(anEditFixture(), restStepIdOf('rest'), { parentId: ROOT, index: 99 }),
    );

    expect(childIds(edited.root)).toEqual(['pushups', 'circuit', 'cooldown', 'rest']);
  });

  it('moves a node into a nested block at the index', () => {
    const edited = unwrap(
      moveNode(anEditFixture(), restStepIdOf('rest'), { parentId: blockIdOf('inner'), index: 0 }),
    );

    expect(childIds(blockById(edited, 'inner'))).toEqual(['rest', 'lunges']);
    expect(childIds(edited.root)).toEqual(['pushups', 'circuit', 'cooldown']);
  });

  it('moves a nested node out to the top level', () => {
    const edited = unwrap(
      moveNode(anEditFixture(), exerciseStepIdOf('lunges'), { parentId: ROOT, index: 1 }),
    );

    expect(childIds(edited.root)).toEqual(['pushups', 'lunges', 'rest', 'circuit', 'cooldown']);
    expect(blockById(edited, 'inner').children).toEqual([]);
  });

  it('carries a block with its whole subtree, in the same order', () => {
    const original = anEditFixture();

    const edited = unwrap(moveNode(original, blockIdOf('circuit'), { parentId: ROOT, index: 0 }));

    expect(childIds(edited.root)).toEqual(['circuit', 'pushups', 'rest', 'cooldown']);
    expect(nodeById(edited, 'circuit')).toBe(nodeById(original, 'circuit'));
  });

  it('leaves the original unchanged and shares untouched subtrees', () => {
    const original = anEditFixture();
    const snapshot = JSON.stringify(original);

    const edited = unwrap(moveNode(original, restStepIdOf('rest'), { parentId: ROOT, index: 0 }));

    expect(JSON.stringify(original)).toBe(snapshot);
    expect(nodeById(edited, 'circuit')).toBe(nodeById(original, 'circuit'));
    expect(Object.isFrozen(edited.root.children)).toBe(true);
  });

  it('returns the same routine when the node would land where it already is', () => {
    const original = anEditFixture();

    expect(unwrap(moveNode(original, restStepIdOf('rest'), { parentId: ROOT, index: 1 }))).toBe(
      original,
    );
  });

  it('returns the same routine when the last child is moved past the end of its own parent', () => {
    const original = anEditFixture();

    expect(unwrap(moveNode(original, restStepIdOf('cooldown'), { parentId: ROOT, index: 4 }))).toBe(
      original,
    );
  });

  it('moves a node into a sibling block (sharing a parent is not being inside the node)', () => {
    const edited = unwrap(
      moveNode(anEditFixture(), exerciseStepIdOf('squats'), {
        parentId: blockIdOf('inner'),
        index: 0,
      }),
    );

    expect(childIds(blockById(edited, 'inner'))).toEqual(['squats', 'lunges']);
  });

  it.each([
    ['the node itself', 'circuit'],
    ['a child of the node', 'inner'],
  ])('refuses to move a block into %s with routines.invalidMove', (_case, target) => {
    const original = anEditFixture();

    const error = unwrapErr(
      moveNode(original, blockIdOf('circuit'), { parentId: blockIdOf(target), index: 0 }),
    );

    expect(error).toMatchObject({
      code: 'routines.invalidMove',
      details: { nodeId: 'circuit', parentId: target },
    });
  });

  it('refuses to move the root with routines.invalidMove', () => {
    expect(
      unwrapErr(moveNode(anEditFixture(), ROOT, { parentId: blockIdOf('circuit'), index: 0 })).code,
    ).toBe('routines.invalidMove');
  });

  it.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'refuses index %p with routines.invalidMove',
    (index) => {
      expect(
        unwrapErr(moveNode(anEditFixture(), restStepIdOf('rest'), { parentId: ROOT, index })),
      ).toMatchObject({ code: 'routines.invalidMove', details: { index } });
    },
  );

  it('fails with routines.nodeNotFound for an unknown node or destination', () => {
    const fixture = anEditFixture();

    expect(unwrapErr(moveNode(fixture, restStepIdOf('x'), { parentId: ROOT, index: 0 })).code).toBe(
      'routines.nodeNotFound',
    );
    expect(
      unwrapErr(moveNode(fixture, restStepIdOf('rest'), { parentId: blockIdOf('x'), index: 0 }))
        .code,
    ).toBe('routines.nodeNotFound');
    expect(
      unwrapErr(
        moveNode(fixture, restStepIdOf('rest'), { parentId: blockIdOf('pushups'), index: 0 }),
      ).code,
    ).toBe('routines.nodeNotFound');
  });
});

describe('moveNodeUp / moveNodeDown', () => {
  it('swaps the node with its previous or next sibling', () => {
    const fixture = anEditFixture();

    expect(childIds(unwrap(moveNodeUp(fixture, restStepIdOf('rest'))).root)).toEqual([
      'rest',
      'pushups',
      'circuit',
      'cooldown',
    ]);
    expect(childIds(unwrap(moveNodeDown(fixture, restStepIdOf('rest'))).root)).toEqual([
      'pushups',
      'circuit',
      'rest',
      'cooldown',
    ]);
  });

  it('swaps inside nested blocks', () => {
    const edited = unwrap(moveNodeDown(anEditFixture(), exerciseStepIdOf('squats')));

    expect(childIds(blockById(edited, 'circuit'))).toEqual(['inner', 'squats']);
  });

  it('returns the same routine for the first child up and the last child down', () => {
    const original = anEditFixture();

    expect(unwrap(moveNodeUp(original, exerciseStepIdOf('pushups')))).toBe(original);
    expect(unwrap(moveNodeDown(original, restStepIdOf('cooldown')))).toBe(original);
    expect(unwrap(moveNodeDown(original, exerciseStepIdOf('lunges')))).toBe(original);
  });

  it('returns the same routine for the root', () => {
    const original = anEditFixture();

    expect(unwrap(moveNodeUp(original, ROOT))).toBe(original);
    expect(unwrap(moveNodeDown(original, ROOT))).toBe(original);
  });

  it('fails with routines.nodeNotFound for an unknown node', () => {
    expect(unwrapErr(moveNodeUp(anEditFixture(), restStepIdOf('x'))).code).toBe(
      'routines.nodeNotFound',
    );
    expect(unwrapErr(moveNodeDown(anEditFixture(), restStepIdOf('x'))).code).toBe(
      'routines.nodeNotFound',
    );
  });
});

describe('moveNodeInto ("Move to…")', () => {
  it('makes the node the last child of the destination', () => {
    const edited = unwrap(
      moveNodeInto(anEditFixture(), exerciseStepIdOf('pushups'), blockIdOf('inner')),
    );

    expect(childIds(blockById(edited, 'inner'))).toEqual(['lunges', 'pushups']);
  });

  it('moves the node to the end of its own parent', () => {
    const edited = unwrap(moveNodeInto(anEditFixture(), exerciseStepIdOf('pushups'), ROOT));

    expect(childIds(edited.root)).toEqual(['rest', 'circuit', 'cooldown', 'pushups']);
  });

  it('refuses a destination inside the node with routines.invalidMove', () => {
    expect(
      unwrapErr(moveNodeInto(anEditFixture(), blockIdOf('circuit'), blockIdOf('inner'))).code,
    ).toBe('routines.invalidMove');
  });

  it('fails with routines.nodeNotFound for an unknown destination', () => {
    expect(
      unwrapErr(moveNodeInto(anEditFixture(), restStepIdOf('rest'), blockIdOf('x'))).code,
    ).toBe('routines.nodeNotFound');
  });
});

describe('listMoveDestinations', () => {
  it('lists the top level first, then every block depth-first, with labels from the top down', () => {
    expect(listMoveDestinations(anEditFixture(), exerciseStepIdOf('pushups'))).toEqual([
      { blockId: 'root', path: [], isTopLevel: true, labels: [] },
      { blockId: 'circuit', path: [2], isTopLevel: false, labels: ['Circuit'] },
      { blockId: 'inner', path: [2, 1], isTopLevel: false, labels: ['Circuit', 'Inner'] },
    ]);
  });

  it('leaves out the node itself and its descendants', () => {
    expect(
      listMoveDestinations(anEditFixture(), blockIdOf('circuit')).map(({ blockId }) => blockId),
    ).toEqual(['root']);
    expect(
      listMoveDestinations(anEditFixture(), blockIdOf('inner')).map(({ blockId }) => blockId),
    ).toEqual(['root', 'circuit']);
  });

  it('takes the labels of a block from its own ancestors, not from blocks seen before it', () => {
    const routine = aRoutine()
      .withRoot(
        aBlock()
          .withId('root')
          .with(
            aBlock()
              .withId('warm-up')
              .label('Warm-up')
              .with(aBlock().withId('mobility').label('Mobility').with(aRestStep().withId('r'))),
            aBlock().withId('main').label('Main').with(aRestStep().withId('m')),
          ),
      )
      .build();

    expect(listMoveDestinations(routine, restStepIdOf('r')).map(({ labels }) => labels)).toEqual([
      [],
      ['Warm-up'],
      ['Warm-up', 'Mobility'],
      ['Main'],
    ]);
  });

  it('keeps unnamed blocks as empty labels for the UI to name', () => {
    const routine = aRoutine()
      .withRoot(
        aBlock()
          .withId('root')
          .with(aBlock().withId('unnamed').with(aRestStep().withId('r'))),
      )
      .build();

    expect(listMoveDestinations(routine, restStepIdOf('r'))[1]).toMatchObject({ labels: [''] });
  });

  it('lists nothing for an unknown node', () => {
    expect(listMoveDestinations(anEditFixture(), restStepIdOf('x'))).toEqual([]);
  });

  it('returns a frozen list', () => {
    expect(Object.isFrozen(listMoveDestinations(anEditFixture(), restStepIdOf('rest')))).toBe(true);
  });
});
