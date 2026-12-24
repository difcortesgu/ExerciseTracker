import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { ScrollView, View } from 'react-native';

import { useUnitPreferences } from '@modules/settings';
import type { CompletedSetLog, SetLog } from '@modules/workout';
import {
  BodyText,
  Button,
  Dialog,
  Screen,
  Subheading,
  useLeaveConfirmation,
  useTheme,
} from '@shared/ui';

import type { SessionDetail, SessionExerciseGroup } from '../application/history-dtos';

import { historyRoutes } from './history-routes';
import { QUICK_WORKOUT_NAME, sessionDateText } from './history-texts';
import { outcomeText, totalLines } from './session-detail-texts';
import { SessionLogEditor } from './session-log-editor';
import { SessionLogRow } from './session-log-row';
import type { SessionDetailView } from './use-session-detail';

const SESSION_DELETE_MESSAGE = 'The workout and all its sets are deleted.';
const SAVE_FAILED = 'That could not be saved. Try again.';

type Deletion = { readonly kind: 'log'; readonly log: SetLog } | { readonly kind: 'session' };

interface Editing {
  readonly group: SessionExerciseGroup;
  readonly log: CompletedSetLog;
}

export interface SessionDetailContentProps {
  readonly detail: SessionDetailView;
  readonly session: SessionDetail;
}

/**
 * The loaded session (S4-17): totals, the sets grouped by exercise, the shared set form to correct
 * a set, confirmations before any delete and the shared leave guard for unsaved edits.
 */
export function SessionDetailContent({ detail, session }: SessionDetailContentProps): ReactElement {
  const { spacing } = useTheme();
  const router = useRouter();
  const { units } = useUnitPreferences();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const guard = useLeaveConfirmation({
    shouldConfirm: hasUnsavedEdits,
    title: 'Discard changes?',
    message: 'Your changes to this set are not saved.',
    confirmLabel: 'Discard',
    stayLabel: 'Keep editing',
  });
  const record = session.session;

  const confirmDeletion = async (pending: Deletion) => {
    setDeletion(null);
    if (pending.kind === 'log') {
      await detail.deleteLog(pending.log.origin.stepIndex);
    } else if (await detail.deleteSession()) {
      guard.leaveWith(() =>
        router.canGoBack() ? router.back() : router.replace(historyRoutes.list()),
      );
    }
  };

  return (
    <Screen title={record.routine?.name ?? QUICK_WORKOUT_NAME}>
      <ScrollView contentContainerStyle={{ gap: spacing.medium }}>
        <BodyText tone="textMuted">{sessionDateText(record.startedAt)}</BodyText>
        <BodyText>{outcomeText(record)}</BodyText>
        {totalLines(record).map(({ label, value }) => (
          <View
            key={label}
            accessible
            accessibilityLabel={`${label} ${value}`}
            style={{ flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <BodyText tone="textMuted">{label}</BodyText>
            <BodyText>{value}</BodyText>
          </View>
        ))}
        {session.groups.length === 0 ? (
          <BodyText>No sets are left in this workout.</BodyText>
        ) : null}
        {session.groups.map((group, index) => (
          <View key={`${group.exerciseId}-${index}`}>
            <Subheading>{group.exerciseName}</Subheading>
            {group.logs.map((log) => (
              <SessionLogRow
                key={log.origin.stepIndex}
                exerciseName={group.exerciseName}
                log={log}
                units={units}
                onEdit={(chosen) =>
                  chosen.status === 'completed' && setEditing({ group, log: chosen })
                }
                onDelete={(chosen) => setDeletion({ kind: 'log', log: chosen })}
              />
            ))}
          </View>
        ))}
        {detail.actionFailed ? <BodyText>{SAVE_FAILED}</BodyText> : null}
        <Button
          label="Delete workout"
          variant="destructive"
          onPress={() => setDeletion({ kind: 'session' })}
        />
      </ScrollView>
      {editing === null ? null : (
        <SessionLogEditor
          key={editing.log.origin.stepIndex}
          group={editing.group}
          log={editing.log}
          units={units}
          onSave={(values) => detail.updateLog(editing.log.origin.stepIndex, values)}
          onClose={() => setEditing(null)}
          onChangedChange={setHasUnsavedEdits}
        />
      )}
      <Dialog
        visible={deletion !== null}
        title={deletion?.kind === 'session' ? 'Delete this workout?' : 'Delete this set?'}
        {...(deletion?.kind === 'session' ? { message: SESSION_DELETE_MESSAGE } : {})}
        actions={
          deletion === null
            ? []
            : [
                {
                  label: 'Delete',
                  variant: 'destructive',
                  onPress: () => void confirmDeletion(deletion),
                },
                { label: 'Cancel', variant: 'secondary', onPress: () => setDeletion(null) },
              ]
        }
        onDismiss={() => setDeletion(null)}
      />
      <Dialog {...guard.dialog} />
    </Screen>
  );
}
