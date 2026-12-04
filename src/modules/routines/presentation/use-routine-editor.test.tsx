import { act, renderHook, waitFor } from '@testing-library/react-native';

import { domainError } from '@shared/domain/domain-error';
import { durationFromSeconds, toSeconds } from '@shared/domain/duration';
import { err, ok } from '@shared/domain/result';
import { anEditFixture } from '@test/builders/edit-fixture';
import { aRoutineCheck } from '@test/builders/routine-dtos.builder';
import { blockIdOf, exerciseStepIdOf, restStepIdOf } from '@test/builders/routine-ids';
import { aBlock, aRoutine } from '@test/builders/routine.builder';
import {
  PUSHUPS,
  stubbedRoutineHarness,
  withRoutineContainer,
  type RoutineHarnessOptions,
} from '@test/support/routine-app-harness';
import { unwrap } from '@test/support/unwrap';

import type { Routine } from '../domain/routine';
import { moveNodeInto, moveNodeUp } from '../domain/routine-edits';
import { DEFAULT_BLOCK_ROUNDS, DEFAULT_REST_DURATION } from '../domain/routine-node-factory';
import type { SaveRoutine } from '../application/save-routine';

import { useRoutineEditor } from './use-routine-editor';

const root = blockIdOf('root');
const seconds = (value: number) => unwrap(durationFromSeconds(value));

async function renderEditor(
  initial: Routine = anEditFixture(),
  options: RoutineHarnessOptions = {},
) {
  const harness = stubbedRoutineHarness(options);
  const view = await renderHook(() => useRoutineEditor(initial), {
    wrapper: withRoutineContainer(harness.container),
  });
  return { ...view, harness };
}

const rowIndex = (editor: ReturnType<typeof useRoutineEditor>, key: string) =>
  editor.tree.rows.findIndex((row) => row.key === key);

describe('useRoutineEditor — the editor view model (S2-17 to S2-20, ADR-005 §6)', () => {
  describe('unsaved changes', () => {
    it('starts without unsaved changes', async () => {
      const { result } = await renderEditor();

      expect(result.current.tree.isDirty).toBe(false);
    });

    it('counts any edit as an unsaved change', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.setName('Renamed'));

      expect(result.current.tree.routine.name).toBe('Renamed');
      expect(result.current.tree.isDirty).toBe(true);
    });

    it('does not count an edit that changes nothing (Move up on the first node)', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.moveUp(exerciseStepIdOf('pushups')));

      expect(result.current.tree.isDirty).toBe(false);
    });
  });

  describe('adding nodes with the domain defaults (S2-04, S2-18)', () => {
    it('adds a block as the last child, with the factory defaults, expanded', async () => {
      const { result } = await renderEditor(
        aRoutine().withRoot(aBlock().withId('root').withNoChildren()).build(),
      );

      await act(() => result.current.tree.addBlock(root));

      const [block] = result.current.tree.routine.root.children;
      expect(block).toMatchObject({ kind: 'block', repeat: DEFAULT_BLOCK_ROUNDS, children: [] });
      expect(result.current.tree.rows.map((row) => row.kind)).toEqual(['node', 'end', 'end']);
    });

    it('adds a rest of the default duration', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.addRest(blockIdOf('circuit')));

      const circuit = result.current.tree.routine.root.children[2];
      const added = circuit?.kind === 'block' ? circuit.children.at(-1) : undefined;
      expect(added).toMatchObject({ kind: 'rest', duration: DEFAULT_REST_DURATION });
    });

    it('adds a picked exercise through CreateExerciseStep (its default mode)', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.addExercise(root, PUSHUPS.item.id));

      expect(result.current.tree.routine.root.children.at(-1)).toMatchObject({
        kind: 'exercise',
        exerciseId: PUSHUPS.item.id,
        mode: 'reps',
      });
    });

    it('adds nothing and says so when the exercise cannot be added', async () => {
      const failed = err(domainError('routines.unknownExercise', 'gone'));
      const { result } = await renderEditor(anEditFixture(), {
        overrides: { createExerciseStep: () => Promise.resolve(failed) },
      });

      await act(() => result.current.addExercise(root, PUSHUPS.item.id));

      expect(result.current.tree.isDirty).toBe(false);
      expect(result.current.addExerciseError).toBe(
        'This exercise does not exist any more. Choose another one.',
      );
    });

    it('inserts a ready-made block (a template) at the end of the chosen block', async () => {
      const { result, harness } = await renderEditor();
      const tabata = harness.nodeFactory.block({ label: 'Tabata', repeat: 8 });

      await act(() => result.current.tree.insertNode(root, tabata));

      expect(result.current.tree.routine.root.children.at(-1)).toBe(tabata);
    });
  });

  describe('editing nodes through the domain edits (S2-05)', () => {
    it('updates a block’s rounds and rest between rounds', async () => {
      const { result } = await renderEditor();

      await act(() =>
        result.current.tree.updateBlock(blockIdOf('circuit'), {
          repeat: 5,
          restBetweenRounds: seconds(30),
        }),
      );

      expect(result.current.tree.routine.root.children[2]).toMatchObject({ repeat: 5 });
    });

    it('updates a rest’s duration', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.updateRest(restStepIdOf('rest'), seconds(45)));

      const rest = result.current.tree.routine.root.children[1];
      expect(rest?.kind === 'rest' && toSeconds(rest.duration)).toBe(45);
    });

    it('switches the mode, adds, changes and removes sets', async () => {
      const { result } = await renderEditor();
      const pushups = exerciseStepIdOf('pushups');

      await act(() => result.current.tree.setMode(pushups, 'reps'));
      await act(() => result.current.tree.addSet(pushups));
      await act(() => result.current.tree.updateSet(pushups, 1, { target: { reps: 12 } }));
      await act(() => result.current.tree.removeSet(pushups, 0));

      expect(result.current.tree.routine.root.children[0]).toMatchObject({
        mode: 'reps',
        sets: [{ target: { reps: 12 } }],
      });
    });

    it('refers a step to another exercise', async () => {
      const { result } = await renderEditor();

      await act(() =>
        result.current.tree.changeExercise(exerciseStepIdOf('pushups'), PUSHUPS.item.id),
      );

      expect(result.current.tree.routine.root.children[0]).toMatchObject({
        exerciseId: PUSHUPS.item.id,
      });
    });

    it('removes a node with its subtree', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.remove(blockIdOf('circuit')));

      expect(result.current.tree.routine.root.children.map((node) => node.id)).toEqual([
        exerciseStepIdOf('pushups'),
        restStepIdOf('rest'),
        restStepIdOf('cooldown'),
      ]);
    });
  });

  describe('moving with buttons and drops — one reorder rule (S2-19)', () => {
    it('Move up / Move down / Move to… move the node and keep it in focus', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.moveDown(exerciseStepIdOf('pushups')));
      expect(result.current.tree.routine.root.children[1]?.id).toBe(exerciseStepIdOf('pushups'));
      expect(result.current.tree.focusedNodeId).toBe(exerciseStepIdOf('pushups'));

      await act(() => result.current.tree.moveInto(restStepIdOf('cooldown'), blockIdOf('circuit')));
      expect(result.current.tree.focusedNodeId).toBe(restStepIdOf('cooldown'));
    });

    it('lists the "Move to…" destinations from the domain (not the node itself or its descendants)', async () => {
      const { result } = await renderEditor();

      const destinations = result.current.tree.moveDestinations(blockIdOf('circuit'));

      expect(destinations.map((destination) => destination.blockId)).toEqual([root]);
    });

    it('a drop equals the button path for the same move (drop at index 0 ≡ Move up)', async () => {
      const { result } = await renderEditor();

      let accepted = false;
      await act(() => {
        accepted = result.current.tree.drop(rowIndex(result.current, 'rest'), 0);
      });

      expect(accepted).toBe(true);
      expect(result.current.tree.routine).toEqual(
        unwrap(moveNodeUp(anEditFixture(), restStepIdOf('rest'))),
      );
      expect(result.current.tree.isDirty).toBe(true);
      expect(result.current.tree.focusedNodeId).toBe(restStepIdOf('rest'));
    });

    it('a drop on another block’s end equals "Move to…" that block', async () => {
      const { result } = await renderEditor();

      await act(() => {
        result.current.tree.drop(
          rowIndex(result.current, 'cooldown'),
          rowIndex(result.current, 'end:circuit'),
        );
      });

      expect(result.current.tree.routine).toEqual(
        unwrap(moveNodeInto(anEditFixture(), restStepIdOf('cooldown'), blockIdOf('circuit'))),
      );
    });

    it('moves a dropped block with its whole subtree, in order', async () => {
      const { result } = await renderEditor();
      await act(() => result.current.tree.collapse(blockIdOf('circuit')));

      await act(() => {
        result.current.tree.drop(rowIndex(result.current, 'circuit'), 0);
      });

      const [moved] = result.current.tree.routine.root.children;
      expect(moved?.kind === 'block' && moved.children.map((child) => child.id)).toEqual([
        exerciseStepIdOf('squats'),
        blockIdOf('inner'),
      ]);
    });

    it('rejects a drop inside the dragged block itself: nothing changes (snap back)', async () => {
      const { result } = await renderEditor();
      const before = result.current.tree.routine;

      let accepted = true;
      await act(() => {
        // The expanded circuit dropped right below its own first child.
        accepted = result.current.tree.drop(
          rowIndex(result.current, 'circuit'),
          rowIndex(result.current, 'squats'),
        );
      });

      expect(accepted).toBe(false);
      expect(result.current.tree.routine).toBe(before);
      expect(result.current.tree.isDirty).toBe(false);
    });
  });

  describe('collapse (A11) and jumping to problems (S2-17)', () => {
    it('collapses and expands blocks in the editor only', async () => {
      const { result } = await renderEditor();

      await act(() => result.current.tree.toggleCollapsed(blockIdOf('circuit')));
      expect(result.current.tree.rows.map((row) => row.key)).not.toContain('squats');
      expect(result.current.tree.isDirty).toBe(false);

      await act(() => result.current.tree.toggleCollapsed(blockIdOf('circuit')));
      expect(result.current.tree.rows.map((row) => row.key)).toContain('squats');
    });

    it('showing a problem expands its collapsed ancestors and focuses its node', async () => {
      const { result } = await renderEditor();
      await act(() => result.current.tree.toggleCollapsed(blockIdOf('circuit')));
      await act(() => result.current.tree.toggleCollapsed(blockIdOf('inner')));

      await act(() => result.current.tree.showPath([2, 1, 0]));

      expect(result.current.tree.rows.map((row) => row.key)).toContain('lunges');
      expect(result.current.tree.focusedNodeId).toBe(exerciseStepIdOf('lunges'));
    });
  });

  describe('readiness (S2-13, S2-17)', () => {
    it('checks the routine through CheckRoutine and again after an edit', async () => {
      const checked: Routine[] = [];
      const { result } = await renderEditor(anEditFixture(), {
        overrides: {
          checkRoutine: (routine) => {
            checked.push(routine);
            return Promise.resolve(ok(aRoutineCheck().build()));
          },
        },
      });

      await waitFor(() => expect(result.current.readiness.check.status).toBe('loaded'));
      await act(() => result.current.tree.setName('Renamed'));

      await waitFor(() => expect(checked.at(-1)?.name).toBe('Renamed'));
    });
  });

  describe('saving (S2-17, D6)', () => {
    it('saves the routine as it is; the stored routine becomes the saved state', async () => {
      const saveRoutine: jest.MockedFunction<SaveRoutine> = jest.fn((routine) =>
        Promise.resolve(
          ok({ routine: { ...routine, name: 'Demo circuit' }, check: aRoutineCheck().build() }),
        ),
      );
      const { result } = await renderEditor(anEditFixture(), { overrides: { saveRoutine } });
      await act(() => result.current.tree.setName('  Demo   circuit '));

      await act(() => result.current.saving.save());

      expect(saveRoutine).toHaveBeenCalledWith(
        expect.objectContaining({ name: '  Demo   circuit ' }),
      );
      expect(result.current.saving.state).toEqual({ status: 'saved' });
      expect(result.current.tree.routine.name).toBe('Demo circuit');
      expect(result.current.tree.isDirty).toBe(false);
    });

    it('keeps the changes and reports the field issues when the name is too long', async () => {
      const issue = {
        ...domainError('routines.nameTooLong', 'Use at most 80 characters.'),
        field: 'name' as const,
      };
      const failed = err({
        ...domainError('routines.invalidDetails', 'Check the details.'),
        issues: [issue],
      });
      const { result } = await renderEditor(anEditFixture(), {
        overrides: { saveRoutine: () => Promise.resolve(failed) },
      });
      await act(() => result.current.tree.setName('x'.repeat(81)));

      await act(() => result.current.saving.save());

      expect(result.current.saving.fieldErrors).toEqual({ name: 'Use at most 80 characters.' });
      expect(result.current.tree.isDirty).toBe(true);
    });

    it('reports a storage failure', async () => {
      const failed = err(domainError('routines.storageFailed', 'disk full'));
      const { result } = await renderEditor(anEditFixture(), {
        overrides: { saveRoutine: () => Promise.resolve(failed) },
      });

      await act(() => result.current.saving.save());

      expect(result.current.saving.state).toEqual({
        status: 'failed',
        message: 'Your routines could not be read or saved on this phone. Try again.',
      });
    });
  });
});
