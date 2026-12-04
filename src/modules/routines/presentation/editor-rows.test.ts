import { anEditFixture } from '@test/builders/edit-fixture';
import { aRoutine } from '@test/builders/routine.builder';
import { blockIdOf, exerciseStepIdOf } from '@test/builders/routine-ids';

import type { BlockId } from '../domain/routine';

import { buildEditorRows, nodeAtPath, type EditorRow } from './editor-rows';

const NOTHING_COLLAPSED: ReadonlySet<BlockId> = new Set();

/** A readable picture of the rows: `node:<id>@<depth>` or `end:<block id>@<depth>`. */
const describeRows = (rows: readonly EditorRow[]): readonly string[] =>
  rows.map((row) =>
    row.kind === 'node'
      ? `node:${row.located.node.id}@${row.located.depth}`
      : `end:${row.block.node.id}@${row.depth}`,
  );

describe('buildEditorRows — the editor list of rows (S2-18, ADR-005 §10)', () => {
  it('shows the top level as rows, indented by depth, with an end row after each expanded block', () => {
    const rows = buildEditorRows(anEditFixture(), NOTHING_COLLAPSED);

    expect(describeRows(rows)).toEqual([
      'node:pushups@1',
      'node:rest@1',
      'node:circuit@1',
      'node:squats@2',
      'node:inner@2',
      'node:lunges@3',
      'end:inner@3',
      'end:circuit@2',
      'node:cooldown@1',
      'end:root@1',
    ]);
  });

  it('never shows the root block itself; its end row holds the top-level Add (A2)', () => {
    const rows = buildEditorRows(aRoutine().with().build(), NOTHING_COLLAPSED);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'end', depth: 1, isTopLevel: true });
  });

  it('hides the children and the end row of a collapsed block, keeping the block row', () => {
    const rows = buildEditorRows(anEditFixture(), new Set([blockIdOf('circuit')]));

    expect(describeRows(rows)).toEqual([
      'node:pushups@1',
      'node:rest@1',
      'node:circuit@1',
      'node:cooldown@1',
      'end:root@1',
    ]);
    expect(rows[2]).toMatchObject({ kind: 'node', collapsed: true });
  });

  it('hides everything below a collapsed inner block only', () => {
    const rows = buildEditorRows(anEditFixture(), new Set([blockIdOf('inner')]));

    expect(describeRows(rows)).toContain('node:inner@2');
    expect(describeRows(rows)).not.toContain('node:lunges@3');
    expect(describeRows(rows)).not.toContain('end:inner@3');
    expect(describeRows(rows)).toContain('end:circuit@2');
  });

  it('marks expanded blocks as not collapsed and leaves as not collapsible', () => {
    const rows = buildEditorRows(anEditFixture(), NOTHING_COLLAPSED);

    expect(rows[2]).toMatchObject({ kind: 'node', collapsed: false });
    expect(rows[0]).toMatchObject({ kind: 'node', collapsed: false });
  });

  it('gives each row a stable, unique key', () => {
    const keys = buildEditorRows(anEditFixture(), NOTHING_COLLAPSED).map((row) => row.key);

    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('pushups');
    expect(keys).toContain('end:circuit');
  });

  it('carries the end row’s block position, for "Add" and for drops below it', () => {
    const rows = buildEditorRows(anEditFixture(), NOTHING_COLLAPSED);
    const circuitEnd = rows.find((row) => row.key === 'end:circuit');

    expect(circuitEnd).toMatchObject({
      kind: 'end',
      isTopLevel: false,
      block: { parentId: blockIdOf('root'), index: 2, depth: 1 },
    });
  });
});

describe('nodeAtPath — where a problem points (S2-17)', () => {
  it('finds the node at a path and the blocks above it, outermost first', () => {
    expect(nodeAtPath(anEditFixture(), [2, 1, 0])).toEqual({
      nodeId: exerciseStepIdOf('lunges'),
      ancestorIds: [blockIdOf('circuit'), blockIdOf('inner')],
    });
  });

  it('has nothing to show for the routine itself or a path that no longer exists', () => {
    expect(nodeAtPath(anEditFixture(), [])).toBeNull();
    expect(nodeAtPath(anEditFixture(), [9])).toBeNull();
  });
});
