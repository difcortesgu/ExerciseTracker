import { useRouter } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { FlatList, View } from 'react-native';

import {
  BodyText,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  useTheme,
} from '@shared/ui';

import type { RoutineListItem } from '../application/routine-dtos';

import { routineErrorMessage } from './routine-error-texts';
import { RoutineListRow } from './routine-list-row';
import { routineRoutes } from './routine-routes';
import { routineDisplayName } from './routine-texts';
import { useRoutineList, type RoutineActionFailure, type RoutineList } from './use-routine-list';

const NEW_ROUTINE_LABEL = 'New routine';

const ACTION_FAILED: Readonly<Record<RoutineActionFailure, string>> = {
  duplicate: 'Could not duplicate the routine.',
  delete: 'Could not delete the routine.',
};

const keyOf = (item: RoutineListItem) => item.id;

interface ListContentProps {
  readonly routines: RoutineList;
  readonly onOpen: (item: RoutineListItem) => void;
  readonly onMore: (item: RoutineListItem) => void;
  readonly onCreate: () => void;
}

function ListContent({ routines, onOpen, onMore, onCreate }: ListContentProps): ReactElement {
  const { list } = routines;
  switch (list.status) {
    case 'loading':
      return <LoadingState label="Loading routines" />;
    case 'failed':
      return (
        <ErrorState
          title="Could not load routines"
          message={routineErrorMessage(list.error)}
          onRetry={routines.reload}
        />
      );
    case 'loaded':
      return list.value.length === 0 ? (
        <EmptyState
          message="No routines yet"
          action={{ label: NEW_ROUTINE_LABEL, onPress: onCreate }}
        />
      ) : (
        <FlatList
          data={list.value}
          keyExtractor={keyOf}
          renderItem={({ item }) => <RoutineListRow item={item} onOpen={onOpen} onMore={onMore} />}
        />
      );
  }
}

interface RowActionsProps {
  readonly item: RoutineListItem | null;
  readonly onDuplicate: (item: RoutineListItem) => void;
  readonly onDelete: (item: RoutineListItem) => void;
  readonly onClose: () => void;
}

function RowActions({ item, onDuplicate, onDelete, onClose }: RowActionsProps): ReactElement {
  const name = item === null ? '' : routineDisplayName(item.name);
  return (
    <Dialog
      visible={item !== null}
      title={name}
      accessibilityLabel={`Actions for '${name}'`}
      actions={
        item === null
          ? []
          : [
              { label: 'Duplicate', variant: 'secondary', onPress: () => onDuplicate(item) },
              { label: 'Delete', variant: 'destructive', onPress: () => onDelete(item) },
              { label: 'Cancel', variant: 'secondary', onPress: onClose },
            ]
      }
      onDismiss={onClose}
    />
  );
}

interface DeleteConfirmationProps {
  readonly item: RoutineListItem | null;
  readonly onConfirm: (item: RoutineListItem) => void;
  readonly onCancel: () => void;
}

function DeleteConfirmation({ item, onConfirm, onCancel }: DeleteConfirmationProps): ReactElement {
  return (
    <Dialog
      visible={item !== null}
      title={item === null ? '' : `Delete '${routineDisplayName(item.name)}'?`}
      message="The routine is removed from this phone."
      actions={
        item === null
          ? []
          : [
              { label: 'Delete routine', variant: 'destructive', onPress: () => onConfirm(item) },
              { label: 'Cancel', variant: 'secondary', onPress: onCancel },
            ]
      }
      onDismiss={onCancel}
    />
  );
}

/**
 * Routines tab (S2-16): every routine with its status (Ready with the estimated total, or Draft
 * with its number of problems) and number of exercises, newest first; New routine in thumb reach;
 * Duplicate and Delete (with confirmation) from each row's "More" actions. The list refreshes when
 * the tab is shown again (back from the editor).
 */
export function RoutinesScreen(): ReactElement {
  const routines = useRoutineList();
  const router = useRouter();
  const { spacing } = useTheme();
  const [actionsFor, setActionsFor] = useState<RoutineListItem | null>(null);
  const [deleting, setDeleting] = useState<RoutineListItem | null>(null);

  const open = useCallback(
    (item: RoutineListItem) => router.push(routineRoutes.edit(item.id)),
    [router],
  );
  const create = useCallback(() => router.push(routineRoutes.create()), [router]);
  const hasRoutines = routines.list.status === 'loaded' && routines.list.value.length > 0;

  return (
    <Screen title="Routines">
      {routines.actionFailure === null ? null : (
        <View accessibilityLiveRegion="polite">
          <BodyText>{ACTION_FAILED[routines.actionFailure]}</BodyText>
        </View>
      )}
      <View style={{ flex: 1, gap: spacing.medium }}>
        <ListContent routines={routines} onOpen={open} onMore={setActionsFor} onCreate={create} />
      </View>
      {hasRoutines ? <Button label={NEW_ROUTINE_LABEL} onPress={create} /> : null}
      <RowActions
        item={actionsFor}
        onDuplicate={(item) => {
          setActionsFor(null);
          void routines.duplicate(item.id);
        }}
        onDelete={(item) => {
          setActionsFor(null);
          setDeleting(item);
        }}
        onClose={() => setActionsFor(null)}
      />
      <DeleteConfirmation
        item={deleting}
        onConfirm={(item) => {
          setDeleting(null);
          void routines.remove(item.id);
        }}
        onCancel={() => setDeleting(null)}
      />
    </Screen>
  );
}
