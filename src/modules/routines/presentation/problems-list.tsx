import type { ReactElement } from 'react';
import { View } from 'react-native';

import { Button, useTheme } from '@shared/ui';

import type { RoutineIssue } from '../domain/routine-readiness';
import type { NodePath } from '../domain/validate-routine';

/**
 * The problems of a draft (S2-17, S2-23): each with the domain's message (never rewritten here);
 * tapping one shows its node in the editor.
 */
export function ProblemsList({
  issues,
  onShow,
}: {
  readonly issues: readonly RoutineIssue[];
  readonly onShow: (path: NodePath) => void;
}): ReactElement {
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel="Problems" style={{ gap: spacing.small }}>
      {issues.map((issue, index) => (
        <Button
          // Issues have no ids; the domain's order is stable for a given routine.
          key={`${issue.code}:${issue.path.join('.')}:${index}`}
          label={issue.message}
          accessibilityHint="Shows where the problem is"
          variant="secondary"
          onPress={() => onShow(issue.path)}
        />
      ))}
    </View>
  );
}
