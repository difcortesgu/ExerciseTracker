import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { BodyText, Button, useTheme } from '@shared/ui';

import type { NodePath } from '../domain/validate-routine';

import { ProblemsList } from './problems-list';
import { problemCountText, totalText } from './routine-texts';
import type { RoutineReadinessView } from './use-routine-check';

const CHECKING = 'Checking…';
const CHECK_FAILED = 'Could not check the routine';

function statusText(readiness: RoutineReadinessView): string {
  const { check } = readiness;
  switch (check.status) {
    case 'loading':
      return CHECKING;
    case 'failed':
      return CHECK_FAILED;
    case 'loaded':
      return check.value.status === 'ready'
        ? `Ready · ${totalText(check.value.estimate)}`
        : `Draft · ${problemCountText(check.value.issues.length)}`;
  }
}

/**
 * The editor's status line (S2-17): Ready with the estimated total, or Draft with its problems
 * (from `CheckRoutine`); the problems open as a list whose items jump to their node.
 */
export function EditorStatus({
  readiness,
  onShowProblem,
}: {
  readonly readiness: RoutineReadinessView;
  readonly onShowProblem: (path: NodePath) => void;
}): ReactElement {
  const { spacing } = useTheme();
  const [showProblems, setShowProblems] = useState(false);
  const { check } = readiness;
  const issues =
    check.status === 'loaded' && check.value.status === 'draft' ? check.value.issues : [];
  return (
    <View style={{ gap: spacing.small }}>
      <View accessible accessibilityLabel="Routine status" accessibilityLiveRegion="polite">
        <BodyText>{statusText(readiness)}</BodyText>
      </View>
      {check.status === 'failed' ? (
        <Button label="Retry" variant="secondary" onPress={readiness.retry} />
      ) : null}
      {issues.length > 0 ? (
        <Button
          label={showProblems ? 'Hide problems' : `Show ${problemCountText(issues.length)}`}
          variant="secondary"
          onPress={() => setShowProblems((shown) => !shown)}
        />
      ) : null}
      {showProblems && issues.length > 0 ? (
        <ProblemsList issues={issues} onShow={onShowProblem} />
      ) : null}
    </View>
  );
}
