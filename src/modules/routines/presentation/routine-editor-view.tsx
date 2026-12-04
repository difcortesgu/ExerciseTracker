import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { type FlatList, View } from 'react-native';
import ReorderableList from 'react-native-reorderable-list';

import { ExercisePicker } from '@modules/exercises';
import { useUnitPreferences } from '@modules/settings';
import { useTheme } from '@shared/ui';

import type { BlockId, ExerciseStepId, Routine } from '../domain/routine';
import type { LocatedNode } from '../domain/routine-iterator';
import type { RoutineIssue } from '../domain/routine-readiness';
import type { NodePath } from '../domain/validate-routine';

import {
  AddMenu,
  DiscardDialog,
  MoveToDialog,
  RemoveBlockDialog,
  type AddChoice,
} from './editor-dialogs';
import { EditorDetails, SaveBar, TabBar, type EditorTab } from './editor-chrome';
import { EditorRowView } from './editor-row';
import type { EditorRow, LocatedBlock } from './editor-rows';
import { blockName, nodeName, TOP_LEVEL } from './node-texts';
import { RoutineEditorRowProvider, type RoutineEditorRowContext } from './routine-editor-context';
import { RoutinePreviewPanel } from './routine-preview-panel';
import { TemplateInsertForm } from './template-insert-form';
import { useRoutineEditor, type RoutineEditor } from './use-routine-editor';

/** Editor rows rendered before the first scroll, and per batch (virtualised, S2-18). */
export const EDITOR_ROWS_PER_BATCH = 10;
/** Upper bound of editor rows mounted at once: a 100+ node routine stays responsive (S2-18). */
export const MAX_MOUNTED_EDITOR_ROWS = 40;
const WINDOW_SCREENS = 5;
/** Where a focused row is scrolled to: a third down the list, so its neighbours stay visible. */
const FOCUS_POSITION = 0.3;

type PickerRequest =
  | { readonly kind: 'add'; readonly parentId: BlockId }
  | { readonly kind: 'change'; readonly stepId: ExerciseStepId };

const pathKey = (path: NodePath): string => path.join('.');
const NO_ISSUES: readonly RoutineIssue[] = [];
const keyOf = (row: EditorRow) => row.key;

function useIssuesByPath(editor: RoutineEditor) {
  const { check } = editor.readiness;
  return useMemo(() => {
    const byPath = new Map<string, RoutineIssue[]>();
    if (check.status === 'loaded' && check.value.status === 'draft') {
      for (const issue of check.value.issues) {
        byPath.set(pathKey(issue.path), [...(byPath.get(pathKey(issue.path)) ?? []), issue]);
      }
    }
    return byPath;
  }, [check]);
}

/** Leaving with unsaved changes asks "Discard changes?" first (S2-17, D6). */
function useLeaveGuard(isDirty: boolean) {
  const [blockedLeave, setBlockedLeave] = useState<(() => void) | null>(null);
  const [discarded, setDiscarded] = useState(false);
  usePreventRemove(isDirty && !discarded, ({ repeat }) => setBlockedLeave(() => repeat));
  useEffect(() => {
    if (discarded) blockedLeave?.();
  }, [discarded, blockedLeave]);
  return {
    asking: blockedLeave !== null && !discarded,
    discard: () => setDiscarded(true),
    keepEditing: () => setBlockedLeave(null),
  };
}

/** Collapse-on-grab for blocks (ADR-005 §10): re-expanded after the drop or a cancelled press. */
function useDragPreparation(editor: RoutineEditor) {
  const expandedOnGrab = useRef<BlockId | null>(null);
  const { tree } = editor;
  const restore = () => {
    if (expandedOnGrab.current !== null) tree.expand(expandedOnGrab.current);
    expandedOnGrab.current = null;
  };
  const prepare = (located: LocatedNode) => {
    const { node } = located;
    if (node.kind === 'block' && !tree.isCollapsed(node.id)) {
      expandedOnGrab.current = node.id;
      tree.collapse(node.id);
    }
  };
  return { prepare, restore };
}

/**
 * The routine editor once the routine is known (S2-17 to S2-23): name, notes and status; the
 * Edit tab with the one reorderable, virtualised list of rows (drag handles plus Move buttons,
 * ADR-005 §10); the Preview tab; Save. All behaviour is in `useRoutineEditor`.
 */
export function RoutineEditorView({ initial }: { readonly initial: Routine }): ReactElement {
  const editor = useRoutineEditor(initial);
  const { units } = useUnitPreferences();
  const { tree } = editor;
  const { spacing } = useTheme();
  const [tab, setTab] = useState<EditorTab>('edit');
  const [addTarget, setAddTarget] = useState<LocatedBlock | null>(null);
  const [templateTarget, setTemplateTarget] = useState<LocatedBlock | null>(null);
  const [picker, setPicker] = useState<PickerRequest | null>(null);
  const [moving, setMoving] = useState<LocatedNode | null>(null);
  const [removing, setRemoving] = useState<LocatedBlock | null>(null);
  const [listKey, setListKey] = useState(0);
  const list = useRef<FlatList<EditorRow>>(null);
  const issuesByPath = useIssuesByPath(editor);
  const leave = useLeaveGuard(tree.isDirty);
  const drag = useDragPreparation(editor);

  const showProblem = useCallback(
    (path: NodePath) => {
      setTab('edit');
      tree.showPath(path);
    },
    [tree],
  );

  const { focus, rows } = tree;
  const scrolledFor = useRef(focus);
  useEffect(() => {
    // Once per focus request (a move or a jump), not on every later edit of the rows.
    if (focus === null || focus === scrolledFor.current) return;
    scrolledFor.current = focus;
    const index = rows.findIndex(
      (row) => row.kind === 'node' && row.located.node.id === focus.nodeId,
    );
    if (index >= 0)
      list.current?.scrollToIndex({ index, animated: true, viewPosition: FOCUS_POSITION });
  }, [focus, rows]);

  const rowContext: RoutineEditorRowContext = {
    tree,
    exercises: editor.readiness.exercises,
    units,
    issuesAt: (path) => issuesByPath.get(pathKey(path)) ?? NO_ISSUES,
    openAddMenu: setAddTarget,
    openMoveTo: setMoving,
    requestRemove: (located) => {
      const { node } = located;
      if (node.kind === 'block' && node.children.length > 0) setRemoving({ ...located, node });
      else tree.remove(node.id);
    },
    pickExerciseFor: (stepId) => setPicker({ kind: 'change', stepId }),
    prepareDrag: drag.prepare,
    cancelDrag: drag.restore,
  };

  const chooseAdd = (choice: AddChoice) => {
    const target = addTarget;
    setAddTarget(null);
    if (target === null) return;
    const parentId = target.node.id;
    if (choice === 'block') tree.addBlock(parentId);
    if (choice === 'rest') tree.addRest(parentId);
    if (choice === 'exercise') setPicker({ kind: 'add', parentId });
    if (choice === 'template') setTemplateTarget(target);
  };

  return (
    <RoutineEditorRowProvider value={rowContext}>
      <View style={{ flex: 1, gap: spacing.small }}>
        <TabBar tab={tab} onChange={setTab} />
        {tab === 'edit' ? (
          <ReorderableList
            key={listKey}
            ref={list}
            data={[...rows]}
            keyExtractor={keyOf}
            renderItem={({ item }) => <EditorRowView row={item} />}
            onReorder={({ from, to }) => {
              if (!tree.drop(from, to)) setListKey((current) => current + 1);
              drag.restore();
            }}
            ListHeaderComponent={<EditorDetails editor={editor} onShowProblem={showProblem} />}
            initialNumToRender={EDITOR_ROWS_PER_BATCH}
            maxToRenderPerBatch={EDITOR_ROWS_PER_BATCH}
            windowSize={WINDOW_SCREENS}
            keyboardShouldPersistTaps="handled"
            onScrollToIndexFailed={() => undefined}
          />
        ) : (
          <View style={{ flex: 1, gap: spacing.medium }}>
            <EditorDetails editor={editor} onShowProblem={showProblem} />
            <RoutinePreviewPanel routine={tree.routine} units={units} onShowProblem={showProblem} />
          </View>
        )}
        <SaveBar editor={editor} />
      </View>
      <AddMenu
        visible={addTarget !== null}
        targetName={
          addTarget === null || addTarget.parentId === null ? TOP_LEVEL : blockName(addTarget.node)
        }
        onChoose={chooseAdd}
        onCancel={() => setAddTarget(null)}
      />
      <ExercisePicker
        visible={picker !== null}
        onPick={(item) => {
          const request = picker;
          setPicker(null);
          if (request?.kind === 'add') void editor.addExercise(request.parentId, item.id);
          if (request?.kind === 'change') tree.changeExercise(request.stepId, item.id);
        }}
        onCancel={() => setPicker(null)}
      />
      <TemplateInsertForm
        target={templateTarget}
        onInsert={(parentId, block) => {
          setTemplateTarget(null);
          tree.insertNode(parentId, block);
        }}
        onCancel={() => setTemplateTarget(null)}
      />
      <MoveToDialog
        nodeName={moving === null ? null : nodeName(moving.node, editor.readiness.exercises)}
        destinations={moving === null ? [] : tree.moveDestinations(moving.node.id)}
        onChoose={(destination) => {
          if (moving !== null) tree.moveInto(moving.node.id, destination.blockId);
          setMoving(null);
        }}
        onCancel={() => setMoving(null)}
      />
      <RemoveBlockDialog
        itemCount={removing === null ? null : removing.node.children.length}
        onConfirm={() => {
          if (removing !== null) tree.remove(removing.node.id);
          setRemoving(null);
        }}
        onCancel={() => setRemoving(null)}
      />
      <DiscardDialog
        visible={leave.asking}
        onDiscard={leave.discard}
        onKeepEditing={leave.keepEditing}
      />
    </RoutineEditorRowProvider>
  );
}
