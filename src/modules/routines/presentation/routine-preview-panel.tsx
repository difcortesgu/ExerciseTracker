import type { ReactElement } from 'react';
import { FlatList, Text, View } from 'react-native';

import type { UnitPreferences } from '@modules/settings';
import { BodyText, ErrorState, Heading, LoadingState, useTheme } from '@shared/ui';

import type { Routine } from '../domain/routine';
import type { NodePath } from '../domain/validate-routine';
import type { PreviewStep } from '../application/routine-dtos';

import { previewStepText } from './preview-texts';
import { ProblemsList } from './problems-list';
import { routineErrorMessage } from './routine-error-texts';
import { estimatedPartText, problemCountText, totalText } from './routine-texts';
import { useRoutinePreview } from './use-routine-preview';

/** Steps rendered before the first scroll, and per batch while scrolling. */
const STEPS_PER_BATCH = 20;
/** Screens' worth of steps kept mounted around the visible ones. */
const WINDOW_SCREENS = 5;
/** Upper bound of step rows mounted at once: 500+ steps never mount 500 rows (S2-23). */
export const MAX_MOUNTED_PREVIEW_STEPS = 60;

const keyOf = (step: PreviewStep) => String(step.number);

function StepRow({ step, units }: { readonly step: PreviewStep; readonly units: UnitPreferences }) {
  const { colors, spacing, typography, interaction } = useTheme();
  const text = previewStepText(step, units);
  return (
    <View
      testID="preview-step"
      accessible
      accessibilityLabel={text}
      style={{
        minHeight: interaction.minTouchTargetSize,
        justifyContent: 'center',
        paddingVertical: spacing.small,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <Text
        style={{
          color: step.kind === 'rest' ? colors.textMuted : colors.text,
          fontSize: typography.bodySize,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

export interface RoutinePreviewPanelProps {
  readonly routine: Routine;
  readonly units: UnitPreferences;
  /** Jump to a problem's node in the editor (switches back to Edit). */
  readonly onShowProblem: (path: NodePath) => void;
}

/**
 * Preview tab of the editor (S2-23, A7): for a Ready routine the total, the estimated part and the
 * numbered, virtualised step list exactly as the timer will play it; for a Draft its problems.
 * Everything shown comes from `PreviewRoutine`.
 */
export function RoutinePreviewPanel({
  routine,
  units,
  onShowProblem,
}: RoutinePreviewPanelProps): ReactElement {
  const { preview, retry } = useRoutinePreview(routine);
  const { spacing } = useTheme();
  switch (preview.status) {
    case 'loading':
      return <LoadingState label="Loading preview" />;
    case 'failed':
      return (
        <ErrorState
          title="Could not show the preview"
          message={routineErrorMessage(preview.error)}
          onRetry={retry}
        />
      );
    case 'loaded': {
      const { value } = preview;
      if (value.status === 'draft') {
        return (
          <View accessibilityLabel="Routine preview" style={{ flex: 1, gap: spacing.medium }}>
            <BodyText>{`Fix ${problemCountText(value.issues.length)} to see the preview`}</BodyText>
            <ProblemsList issues={value.issues} onShow={onShowProblem} />
          </View>
        );
      }
      const estimated = estimatedPartText(value.estimate);
      return (
        <View accessibilityLabel="Routine preview" style={{ flex: 1, gap: spacing.small }}>
          <Heading>{totalText(value.estimate)}</Heading>
          {estimated === null ? null : <BodyText tone="textMuted">{estimated}</BodyText>}
          <FlatList
            data={value.steps}
            keyExtractor={keyOf}
            renderItem={({ item }) => <StepRow step={item} units={units} />}
            initialNumToRender={STEPS_PER_BATCH}
            maxToRenderPerBatch={STEPS_PER_BATCH}
            windowSize={WINDOW_SCREENS}
            removeClippedSubviews
          />
        </View>
      );
    }
  }
}
