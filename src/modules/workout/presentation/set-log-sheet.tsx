import type { ReactElement } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Button, Heading, useTheme } from '@shared/ui';

import { SetLogFields, type SetLogFormView } from './set-log-fields';

export interface SetLogSheetProps {
  /** Exercise name. */
  readonly title: string;
  /** "Set 2/4 · Round 1/3". */
  readonly subtitle: string;
  readonly form: SetLogFormView;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

/**
 * Compact log sheet over the player (S3-19, Q5): not a full-screen modal, so the next step's
 * countdown behind it stays visible and the timer keeps running. Close keeps the prefilled values.
 */
export function SetLogSheet({
  title,
  subtitle,
  form,
  onSave,
  onClose,
}: SetLogSheetProps): ReactElement {
  const { colors, spacing, shape, typography } = useTheme();
  return (
    <View
      accessibilityLabel="Log set"
      style={{
        maxHeight: '60%',
        gap: spacing.medium,
        padding: spacing.medium,
        borderRadius: shape.cornerRadius,
        borderWidth: shape.borderWidth,
        borderColor: colors.accent,
        backgroundColor: colors.background,
      }}
    >
      <Heading>{title}</Heading>
      <Text style={{ color: colors.textMuted, fontSize: typography.bodySize }}>{subtitle}</Text>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: spacing.medium }}
      >
        <SetLogFields form={form} />
      </ScrollView>
      <Button label="Save" onPress={onSave} />
      <Button label="Close" variant="secondary" onPress={onClose} />
    </View>
  );
}
