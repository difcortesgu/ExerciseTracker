import type { ReactElement } from 'react';
import { View } from 'react-native';

import { durationFromSeconds, toSeconds } from '@shared/domain/duration';
import {
  Badge,
  Button,
  DurationInput,
  SegmentedControl,
  TextField,
  WholeNumberInput,
  useTheme,
  type SegmentedOption,
} from '@shared/ui';

import type { Block, ExerciseMode, ExerciseStep, RestStep } from '../domain/routine';
import { ROUTINE_LIMITS } from '../domain/routine-details';

import type { BlockEndRow, EditorRow, NodeRow } from './editor-rows';
import { ExerciseSets } from './exercise-sets';
import { Caption, NodeFrame, Title, useIndent } from './node-frame';
import {
  CUSTOM_BADGE,
  REST_NAME,
  blockAccessibilityLabel,
  blockName,
  collapsedSummary,
  exerciseView,
  nodeName,
  restBetweenRoundsText,
  roundsText,
} from './node-texts';
import { useEditorRowContext } from './routine-editor-context';

/** An emptied rounds field stores 0 rounds, which the domain reports as a problem (drafts). */
const NO_ROUNDS = 0;
const NO_DURATION_SECONDS = 0;

const durationOrNull = (seconds: number) => {
  const result = durationFromSeconds(seconds);
  return result.ok ? result.value : null;
};

function BlockRowView({
  row,
  block,
}: {
  readonly row: NodeRow;
  readonly block: Block;
}): ReactElement {
  const { tree } = useEditorRowContext();
  const { spacing } = useTheme();
  const name = blockName(block);
  const restText = restBetweenRoundsText(block);
  const header = (
    <>
      <View
        accessible
        accessibilityLabel={blockAccessibilityLabel(block, row.located.depth)}
        style={{ flex: 1 }}
      >
        <Title>{name}</Title>
        {row.collapsed ? (
          <Caption>{collapsedSummary(block)}</Caption>
        ) : (
          <>
            <Caption>{roundsText(block.repeat)}</Caption>
            {restText === null ? null : <Caption>{restText}</Caption>}
          </>
        )}
      </View>
      <Button
        label={row.collapsed ? 'Expand' : 'Collapse'}
        accessibilityLabel={`${row.collapsed ? 'Expand' : 'Collapse'} '${name}'`}
        variant="secondary"
        onPress={() => tree.toggleCollapsed(block.id)}
      />
    </>
  );
  return (
    <NodeFrame located={row.located} name={name} header={header}>
      {row.collapsed ? null : (
        <View style={{ gap: spacing.small }}>
          <TextField
            label={`Label, ${name}`}
            value={block.label}
            maxLength={ROUTINE_LIMITS.blockLabelMaxLength}
            placeholder="Block"
            onChangeText={(label) => tree.updateBlock(block.id, { label })}
          />
          <WholeNumberInput
            label={`Rounds, ${name}`}
            value={block.repeat}
            emptyValue={NO_ROUNDS}
            onChange={(repeat) => tree.updateBlock(block.id, { repeat: repeat ?? NO_ROUNDS })}
          />
          <DurationInput
            label={`Rest between rounds, ${name}`}
            seconds={toSeconds(block.restBetweenRounds)}
            emptyValue={NO_DURATION_SECONDS}
            onChange={(seconds) => {
              const restBetweenRounds = durationOrNull(seconds ?? NO_DURATION_SECONDS);
              if (restBetweenRounds !== null) tree.updateBlock(block.id, { restBetweenRounds });
            }}
          />
        </View>
      )}
    </NodeFrame>
  );
}

function RestRowView({
  row,
  rest,
}: {
  readonly row: NodeRow;
  readonly rest: RestStep;
}): ReactElement {
  const { tree, exercises } = useEditorRowContext();
  const name = nodeName(rest, exercises);
  return (
    <NodeFrame located={row.located} name={name} header={<Title>{name}</Title>}>
      <DurationInput
        label={`Duration, ${REST_NAME}`}
        seconds={toSeconds(rest.duration)}
        emptyValue={NO_DURATION_SECONDS}
        onChange={(seconds) => {
          const duration = durationOrNull(seconds ?? NO_DURATION_SECONDS);
          if (duration !== null) tree.updateRest(rest.id, duration);
        }}
      />
    </NodeFrame>
  );
}

const modeOptions = (name: string): readonly SegmentedOption<ExerciseMode>[] => [
  { value: 'timed', label: 'Timed', accessibilityLabel: `Timed mode, ${name}` },
  { value: 'reps', label: 'Reps', accessibilityLabel: `Reps mode, ${name}` },
];

function ExerciseRowView({
  row,
  step,
}: {
  readonly row: NodeRow;
  readonly step: ExerciseStep;
}): ReactElement {
  const { tree, exercises, pickExerciseFor } = useEditorRowContext();
  const { spacing } = useTheme();
  const exercise = exerciseView(step.exerciseId, exercises);
  const offerChange = exercise.status === 'archived' || exercise.status === 'unknown';
  const header = (
    <View style={{ flex: 1, gap: spacing.small / 2 }}>
      <Title>{exercise.name}</Title>
      {exercise.isCustom ? <Badge label={CUSTOM_BADGE} /> : null}
    </View>
  );
  return (
    <NodeFrame located={row.located} name={exercise.name} header={header}>
      <SegmentedControl<ExerciseMode>
        label={`Mode, ${exercise.name}`}
        options={modeOptions(exercise.name)}
        value={step.mode}
        onChange={(mode) => tree.setMode(step.id, mode)}
      />
      <ExerciseSets
        step={step}
        exerciseName={exercise.name}
        trackedMetrics={exercise.trackedMetrics}
      />
      <Button
        label="Change exercise"
        accessibilityLabel={`Change exercise, ${exercise.name}`}
        variant={offerChange ? 'primary' : 'secondary'}
        onPress={() => pickExerciseFor(step.id)}
      />
    </NodeFrame>
  );
}

function NodeRowView({ row }: { readonly row: NodeRow }): ReactElement {
  const { node } = row.located;
  switch (node.kind) {
    case 'block':
      return <BlockRowView row={row} block={node} />;
    case 'rest':
      return <RestRowView row={row} rest={node} />;
    case 'exercise':
      return <ExerciseRowView row={row} step={node} />;
  }
}

/** The end of a block: its **Add** action, at the block's children's indentation (S2-18). */
function BlockEndRowView({ row }: { readonly row: BlockEndRow }): ReactElement {
  const { openAddMenu } = useEditorRowContext();
  const indent = useIndent(row.depth);
  const { spacing } = useTheme();
  const target = row.isTopLevel ? 'top level' : `'${blockName(row.block.node)}'`;
  return (
    <View style={{ marginLeft: indent, paddingVertical: spacing.small }}>
      <Button
        label="Add"
        accessibilityLabel={`Add to ${target}`}
        accessibilityHint="Adds an exercise, a rest, a block or a template"
        variant="secondary"
        onPress={() => openAddMenu(row.block)}
      />
    </View>
  );
}

/** One row of the editor list (S2-18). */
export function EditorRowView({ row }: { readonly row: EditorRow }): ReactElement {
  return row.kind === 'end' ? <BlockEndRowView row={row} /> : <NodeRowView row={row} />;
}
