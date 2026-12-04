import { anEditFixture } from '@test/builders/edit-fixture';
import { blockIdOf, exerciseStepIdOf, restStepIdOf } from '@test/builders/routine-ids';
import { unwrap } from '@test/support/unwrap';

import type { BlockId, Routine } from '../domain/routine';
import { moveNode, moveNodeDown, moveNodeInto, moveNodeUp } from '../domain/routine-edits';

import { buildEditorRows, type EditorRow } from './editor-rows';
import { resolveDrop, type ResolvedDrop } from './resolve-drop';

const NOTHING_COLLAPSED: ReadonlySet<BlockId> = new Set();

/**
 * Fixture rows (nothing collapsed):
 * 0 pushups · 1 rest · 2 circuit · 3 squats · 4 inner · 5 lunges · 6 end:inner · 7 end:circuit ·
 * 8 cooldown · 9 end:root
 */
const fixtureRows = (collapsed = NOTHING_COLLAPSED): readonly EditorRow[] =>
  buildEditorRows(anEditFixture(), collapsed);

const rowIndex = (rows: readonly EditorRow[], key: string): number =>
  rows.findIndex((row) => row.key === key);

/** The routine after applying a drop through the domain's one reorder rule. */
const afterDrop = (routine: Routine, drop: ResolvedDrop | null): Routine => {
  if (drop === null) {
    throw new Error('Expected the drop to resolve to a move.');
  }
  return unwrap(moveNode(routine, drop.nodeId, drop.target));
};

describe('resolveDrop — a drop in the row list → (node, parent, index after removal) (ADR-005 §10)', () => {
  describe('within the same block', () => {
    it('dropping the rest at the top resolves to (top level, 0), the same as Move up', () => {
      const rows = fixtureRows();

      const drop = resolveDrop(rows, rowIndex(rows, 'rest'), 0);

      expect(drop).toEqual({
        nodeId: restStepIdOf('rest'),
        target: { parentId: blockIdOf('root'), index: 0 },
      });
      const routine = anEditFixture();
      expect(afterDrop(routine, drop)).toEqual(unwrap(moveNodeUp(routine, restStepIdOf('rest'))));
    });

    it('dropping a row just below its next sibling is the same as Move down', () => {
      const rows = fixtureRows();

      const drop = resolveDrop(rows, rowIndex(rows, 'pushups'), 1);

      expect(drop?.target).toEqual({ parentId: blockIdOf('root'), index: 1 });
      const routine = anEditFixture();
      expect(afterDrop(routine, drop)).toEqual(
        unwrap(moveNodeDown(routine, exerciseStepIdOf('pushups'))),
      );
    });

    it('counts indices after the dragged node is taken out (the domain convention)', () => {
      const rows = fixtureRows();

      // Below "end:circuit" = after the circuit block, which is index 1 once "rest" is out.
      const drop = resolveDrop(rows, rowIndex(rows, 'rest'), rowIndex(rows, 'end:circuit'));

      expect(drop?.target).toEqual({ parentId: blockIdOf('root'), index: 2 });
    });

    it('dropping below the last row puts the node last at the top level', () => {
      const rows = fixtureRows();

      const drop = resolveDrop(rows, rowIndex(rows, 'pushups'), rows.length - 1);

      expect(drop?.target).toEqual({ parentId: blockIdOf('root'), index: 3 });
      const routine = anEditFixture();
      expect(afterDrop(routine, drop).root.children.at(-1)?.id).toBe(exerciseStepIdOf('pushups'));
    });
  });

  describe('into and out of blocks', () => {
    it('dropping right below an expanded block’s row puts the node first in that block', () => {
      const rows = fixtureRows();

      const drop = resolveDrop(rows, rowIndex(rows, 'cooldown'), rowIndex(rows, 'circuit') + 1);

      expect(drop?.target).toEqual({ parentId: blockIdOf('circuit'), index: 0 });
    });

    it('dropping below a leaf inside a block puts the node after it, in that block', () => {
      const rows = fixtureRows();

      const drop = resolveDrop(rows, rowIndex(rows, 'rest'), rowIndex(rows, 'squats'));

      expect(drop?.target).toEqual({ parentId: blockIdOf('circuit'), index: 1 });
    });

    it('dropping on another block’s end is the same as "Move to…" that block', () => {
      const rows = fixtureRows();

      // Below "end:inner", i.e. above "end:circuit": the end of the circuit block.
      const drop = resolveDrop(rows, rowIndex(rows, 'cooldown'), rowIndex(rows, 'end:circuit'));

      expect(drop?.target).toEqual({ parentId: blockIdOf('circuit'), index: 2 });
      const routine = anEditFixture();
      expect(afterDrop(routine, drop)).toEqual(
        unwrap(moveNodeInto(routine, restStepIdOf('cooldown'), blockIdOf('circuit'))),
      );
    });

    it('dragging a nested node above its block’s end row takes it out to the parent level', () => {
      const rows = fixtureRows();

      // Lunges dropped below "end:inner": after the inner block, inside the circuit.
      const drop = resolveDrop(rows, rowIndex(rows, 'lunges'), rowIndex(rows, 'end:inner'));

      expect(drop?.target).toEqual({ parentId: blockIdOf('circuit'), index: 2 });
    });
  });

  describe('collapsed blocks', () => {
    it('a collapsed block is dragged as one row and dropped like a leaf', () => {
      const rows = fixtureRows(new Set([blockIdOf('circuit')]));

      const drop = resolveDrop(rows, rowIndex(rows, 'circuit'), 0);

      expect(drop).toEqual({
        nodeId: blockIdOf('circuit'),
        target: { parentId: blockIdOf('root'), index: 0 },
      });
      const moved = afterDrop(anEditFixture(), drop).root.children[0];
      expect(moved?.kind === 'block' && moved.children.map((child) => child.id)).toEqual([
        exerciseStepIdOf('squats'),
        blockIdOf('inner'),
      ]);
    });

    it('dropping below a collapsed block puts the node after it, not inside it', () => {
      const rows = fixtureRows(new Set([blockIdOf('circuit')]));

      const drop = resolveDrop(rows, rowIndex(rows, 'pushups'), rowIndex(rows, 'circuit'));

      expect(drop?.target).toEqual({ parentId: blockIdOf('root'), index: 2 });
    });
  });

  describe('drops that change nothing', () => {
    it('a drop at the same place resolves to nothing', () => {
      const rows = fixtureRows();

      expect(resolveDrop(rows, 3, 3)).toBeNull();
    });

    it('end rows cannot be dragged', () => {
      const rows = fixtureRows();

      expect(resolveDrop(rows, rowIndex(rows, 'end:circuit'), 0)).toBeNull();
    });

    it('indices outside the rows resolve to nothing', () => {
      const rows = fixtureRows();

      expect(resolveDrop(rows, rows.length, 0)).toBeNull();
    });
  });
});
