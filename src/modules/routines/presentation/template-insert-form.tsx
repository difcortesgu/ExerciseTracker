import { useState, type ReactElement } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';

import { ExercisePicker } from '@modules/exercises';
import {
  BodyText,
  Button,
  Chip,
  DurationInput,
  Heading,
  Screen,
  Subheading,
  WholeNumberInput,
  useTheme,
} from '@shared/ui';

import type { Block, BlockId } from '../domain/routine';
import type { TemplateField, TemplateIssue } from '../domain/routine-templates';

import type { LocatedBlock } from './editor-rows';
import {
  useTemplateForm,
  type ChosenExercise,
  type FieldInput,
  type TemplateForm,
} from './use-template-form';

function Issues({ issues }: { readonly issues: readonly TemplateIssue[] }) {
  const { colors, typography } = useTheme();
  return (
    <>
      {issues.map((issue, index) => (
        <Text
          key={`${issue.code}:${index}`}
          style={{ color: colors.danger, fontSize: typography.captionSize }}
        >
          {issue.message}
        </Text>
      ))}
    </>
  );
}

function ExercisesField({
  field,
  chosen,
  onChange,
}: {
  readonly field: Extract<TemplateField, { kind: 'exercises' }>;
  readonly chosen: readonly ChosenExercise[];
  readonly onChange: (chosen: readonly ChosenExercise[]) => void;
}): ReactElement {
  const { spacing } = useTheme();
  const [picking, setPicking] = useState(false);
  const canAdd = field.maximum === null || chosen.length < field.maximum;
  return (
    <View style={{ gap: spacing.small }}>
      <Subheading>{field.label}</Subheading>
      {chosen.map((exercise, index) => (
        <View key={`${exercise.exerciseId}:${index}`} style={{ gap: spacing.small }}>
          <BodyText>{exercise.name}</BodyText>
          {field.withRepsTarget ? (
            <WholeNumberInput
              label={`Reps, ${exercise.name}`}
              value={exercise.reps}
              onChange={(reps) =>
                onChange(chosen.map((item, at) => (at === index ? { ...item, reps } : item)))
              }
            />
          ) : null}
          <Button
            label="Remove"
            accessibilityLabel={`Remove '${exercise.name}' from ${field.label}`}
            variant="secondary"
            onPress={() => onChange(chosen.filter((_item, at) => at !== index))}
          />
        </View>
      ))}
      {canAdd ? (
        <Button
          label="Add exercise"
          accessibilityLabel={`Add exercise to ${field.label}`}
          variant="secondary"
          onPress={() => setPicking(true)}
        />
      ) : null}
      <ExercisePicker
        visible={picking}
        onPick={(item) => {
          setPicking(false);
          onChange([...chosen, { exerciseId: item.id, name: item.name, reps: null }]);
        }}
        onCancel={() => setPicking(false)}
      />
    </View>
  );
}

function FieldView({
  form,
  field,
}: {
  readonly form: TemplateForm;
  readonly field: TemplateField;
}) {
  const input = form.inputs[field.key];
  const set = (next: FieldInput) => form.setInput(field.key, next);
  const control = (() => {
    switch (field.kind) {
      case 'wholeNumber':
        return (
          <WholeNumberInput
            label={field.label}
            value={input?.kind === 'number' ? input.value : null}
            onChange={(value) => set({ kind: 'number', value })}
          />
        );
      case 'duration':
        return (
          <DurationInput
            label={field.label}
            seconds={input?.kind === 'number' ? input.value : null}
            onChange={(value) => set({ kind: 'number', value })}
          />
        );
      case 'toggle':
        return (
          <Chip
            label={field.label}
            selected={input?.kind === 'toggle' && input.value}
            onPress={() =>
              set({ kind: 'toggle', value: !(input?.kind === 'toggle' && input.value) })
            }
          />
        );
      case 'exercises':
        return (
          <ExercisesField
            field={field}
            chosen={input?.kind === 'exercises' ? input.value : []}
            onChange={(value) => set({ kind: 'exercises', value })}
          />
        );
    }
  })();
  return (
    <View>
      {control}
      <Issues issues={form.issuesFor(field.key)} />
    </View>
  );
}

function TemplateChooser({ form }: { readonly form: TemplateForm }): ReactElement {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.small }}>
      {form.templates.map((template) => (
        <View key={template.key} style={{ gap: spacing.small / 2 }}>
          <Button label={template.name} variant="secondary" onPress={() => form.choose(template)} />
          <BodyText tone="textMuted">{template.description}</BodyText>
        </View>
      ))}
    </View>
  );
}

export interface TemplateInsertFormProps {
  /** The block "Add" was opened from; `null` = closed. */
  readonly target: LocatedBlock | null;
  readonly onInsert: (parentId: BlockId, block: Block) => void;
  readonly onCancel: () => void;
}

function FormContent({
  target,
  onInsert,
  onCancel,
}: TemplateInsertFormProps & { readonly target: LocatedBlock }) {
  const form = useTemplateForm(target.node.id);
  const { spacing } = useTheme();
  const { template } = form;
  return (
    <View accessibilityLabel="Template form" style={{ flex: 1 }}>
      <Screen title={template === null ? 'Choose a template' : template.name}>
        <ScrollView
          contentContainerStyle={{ gap: spacing.medium }}
          keyboardShouldPersistTaps="handled"
        >
          {template === null ? (
            <TemplateChooser form={form} />
          ) : (
            <>
              <BodyText tone="textMuted">{template.description}</BodyText>
              {form.durationText === null ? null : (
                <View accessible accessibilityLabel={`Duration ${form.durationText}`}>
                  <Heading>{form.durationText}</Heading>
                </View>
              )}
              {template.fields.map((field) => (
                <FieldView key={field.key} form={form} field={field} />
              ))}
            </>
          )}
        </ScrollView>
        {template === null ? null : (
          <Button
            label="Insert"
            onPress={() => {
              const block = form.insert();
              if (block !== null) onInsert(target.node.id, block);
            }}
          />
        )}
        <Button
          label={template === null ? 'Cancel' : 'Back to templates'}
          variant="secondary"
          onPress={template === null ? onCancel : () => form.choose(null)}
        />
      </Screen>
    </View>
  );
}

/**
 * "Add → From template" (S2-22, D3): the registered templates (a new registration appears without UI
 * changes), the chosen template's parameters prefilled with its defaults, the resulting duration,
 * and Insert, which appends the template's ordinary block to the block Add was opened from.
 */
export function TemplateInsertForm({
  target,
  onInsert,
  onCancel,
}: TemplateInsertFormProps): ReactElement {
  return (
    <Modal visible={target !== null} animationType="slide" onRequestClose={onCancel}>
      {target === null ? null : (
        <FormContent target={target} onInsert={onInsert} onCancel={onCancel} />
      )}
    </Modal>
  );
}
