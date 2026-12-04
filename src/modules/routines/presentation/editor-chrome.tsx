import type { ReactElement } from 'react';
import { View } from 'react-native';

import { BodyText, Button, TextField, useTheme } from '@shared/ui';

import type { NodePath } from '../domain/validate-routine';

import { EditorStatus } from './editor-status';
import type { RoutineEditor } from './use-routine-editor';

/** The editor's two tabs (A7): editing the tree, or previewing its step list. */
export type EditorTab = 'edit' | 'preview';

interface EditorDetailsProps {
  readonly editor: RoutineEditor;
  readonly onShowProblem: (path: NodePath) => void;
}

/** Name, notes and status, above the rows or the preview (S2-17). */
export function EditorDetails({ editor, onShowProblem }: EditorDetailsProps): ReactElement {
  const { spacing } = useTheme();
  const { tree, saving } = editor;
  return (
    <View style={{ gap: spacing.medium, paddingBottom: spacing.medium }}>
      <TextField
        label="Routine name"
        value={tree.routine.name}
        placeholder="Untitled routine"
        onChangeText={tree.setName}
        {...(saving.fieldErrors.name === undefined ? {} : { error: saving.fieldErrors.name })}
      />
      <TextField
        label="Notes"
        multiline
        value={tree.routine.notes}
        onChangeText={tree.setNotes}
        {...(saving.fieldErrors.notes === undefined ? {} : { error: saving.fieldErrors.notes })}
      />
      <EditorStatus readiness={editor.readiness} onShowProblem={onShowProblem} />
    </View>
  );
}

/** The Edit / Preview toggle (S2-23, A7). */
export function TabBar({
  tab,
  onChange,
}: {
  readonly tab: EditorTab;
  readonly onChange: (tab: EditorTab) => void;
}) {
  const { spacing } = useTheme();
  const tabs: readonly { readonly value: EditorTab; readonly label: string }[] = [
    { value: 'edit', label: 'Edit' },
    { value: 'preview', label: 'Preview' },
  ];
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.small }}>
      {tabs.map(({ value, label }) => (
        <View key={value} style={{ flex: 1 }}>
          <TabButton label={label} selected={tab === value} onPress={() => onChange(value)} />
        </View>
      ))}
    </View>
  );
}

function TabButton({
  label,
  selected,
  onPress,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  return (
    <View
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      accessible
    >
      <Button label={label} variant={selected ? 'primary' : 'secondary'} onPress={onPress} />
    </View>
  );
}

/** Save, with its confirmation or failure announced politely (S2-17, D6). */
export function SaveBar({ editor }: { readonly editor: RoutineEditor }): ReactElement {
  const { spacing } = useTheme();
  const { saving, tree } = editor;
  return (
    <View style={{ gap: spacing.small }}>
      <View accessibilityLiveRegion="polite">
        {saving.state.status === 'saved' && !tree.isDirty ? <BodyText>Saved</BodyText> : null}
        {saving.state.status === 'failed' ? <BodyText>{saving.state.message}</BodyText> : null}
        {editor.addExerciseError === null ? null : <BodyText>{editor.addExerciseError}</BodyText>}
      </View>
      <Button
        label="Save"
        disabled={saving.state.status === 'saving'}
        onPress={() => void saving.save()}
      />
    </View>
  );
}
