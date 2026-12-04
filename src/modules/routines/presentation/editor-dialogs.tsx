import type { ReactElement } from 'react';

import { Dialog } from '@shared/ui';

import type { MoveDestination } from '../domain/routine-edits';

import { destinationText, itemsText } from './node-texts';

/** What the Add menu can add (S2-18). */
export type AddChoice = 'exercise' | 'rest' | 'block' | 'template';

const ADD_CHOICES: readonly { readonly choice: AddChoice; readonly label: string }[] = [
  { choice: 'exercise', label: 'Exercise' },
  { choice: 'rest', label: 'Rest' },
  { choice: 'block', label: 'Block' },
  { choice: 'template', label: 'From template' },
];

export function AddMenu({
  targetName,
  visible,
  onChoose,
  onCancel,
}: {
  readonly targetName: string;
  readonly visible: boolean;
  readonly onChoose: (choice: AddChoice) => void;
  readonly onCancel: () => void;
}): ReactElement {
  return (
    <Dialog
      visible={visible}
      title={`Add to ${targetName}`}
      accessibilityLabel="Add menu"
      actions={[
        ...ADD_CHOICES.map(({ choice, label }) => ({
          label,
          variant: 'secondary' as const,
          onPress: () => onChoose(choice),
        })),
        { label: 'Cancel', variant: 'secondary' as const, onPress: onCancel },
      ]}
      onDismiss={onCancel}
    />
  );
}

/** "Move to…" (S2-19): the top level and every block except the node and its descendants. */
export function MoveToDialog({
  nodeName,
  destinations,
  onChoose,
  onCancel,
}: {
  readonly nodeName: string | null;
  readonly destinations: readonly MoveDestination[];
  readonly onChoose: (destination: MoveDestination) => void;
  readonly onCancel: () => void;
}): ReactElement {
  return (
    <Dialog
      visible={nodeName !== null}
      title={`Move '${nodeName ?? ''}' to…`}
      accessibilityLabel="Move destinations"
      actions={[
        ...destinations.map((destination) => ({
          label: destinationText(destination),
          variant: 'secondary' as const,
          onPress: () => onChoose(destination),
        })),
        { label: 'Cancel', variant: 'secondary' as const, onPress: onCancel },
      ]}
      onDismiss={onCancel}
    />
  );
}

/** "Remove block and its n items?" (S2-18): only blocks with children ask first. */
export function RemoveBlockDialog({
  itemCount,
  onConfirm,
  onCancel,
}: {
  readonly itemCount: number | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  return (
    <Dialog
      visible={itemCount !== null}
      title={`Remove block and its ${itemsText(itemCount ?? 0)}?`}
      actions={[
        { label: 'Remove', variant: 'destructive', onPress: onConfirm },
        { label: 'Cancel', variant: 'secondary', onPress: onCancel },
      ]}
      onDismiss={onCancel}
    />
  );
}

/** "Discard changes?" when leaving with unsaved changes (S2-17, D6). */
export function DiscardDialog({
  visible,
  onDiscard,
  onKeepEditing,
}: {
  readonly visible: boolean;
  readonly onDiscard: () => void;
  readonly onKeepEditing: () => void;
}): ReactElement {
  return (
    <Dialog
      visible={visible}
      title="Discard changes?"
      message="Your changes to this routine are not saved."
      actions={[
        { label: 'Discard', variant: 'destructive', onPress: onDiscard },
        { label: 'Keep editing', variant: 'secondary', onPress: onKeepEditing },
      ]}
      onDismiss={onKeepEditing}
    />
  );
}
