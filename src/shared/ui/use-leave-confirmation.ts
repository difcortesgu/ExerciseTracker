import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import type { DialogProps } from './dialog';

export interface LeaveConfirmationOptions {
  /** While true, leaving (header back or Android back) asks first. */
  readonly shouldConfirm: boolean;
  readonly title: string;
  readonly message: string;
  /** The destructive action that leaves, e.g. "Discard" or "End". */
  readonly confirmLabel: string;
  /** The action that stays, e.g. "Keep editing" or "Keep going". */
  readonly stayLabel: string;
  /** Runs after the user confirmed and before the screen is left (e.g. delete copied photos). */
  readonly onConfirm?: () => void | Promise<void>;
  /**
   * Whether confirming also leaves the screen (default). The workout player sets `false`: "End"
   * ends the workout and the screen stays to show the summary.
   */
  readonly leaveAfterConfirm?: boolean;
}

export interface LeaveConfirmation {
  /** Props for the shared `Dialog`: `<Dialog {...guard.dialog} />`. */
  readonly dialog: DialogProps;
  /** Switches the guard off and runs `action` (e.g. navigate after a successful save). */
  readonly leaveWith: (action: () => void) => void;
  /** Opens the same dialog without a navigation attempt (an explicit "End workout" button). */
  readonly ask: () => void;
}

/**
 * Leave-confirmation guard shared by every screen with something to lose (exercise form, routine
 * editor, workout player; S3-02). It intercepts removal of the screen, asks with the given texts
 * and either repeats the blocked navigation (confirm) or stays (cancel).
 */
export function useLeaveConfirmation(options: LeaveConfirmationOptions): LeaveConfirmation {
  const { shouldConfirm, title, message, confirmLabel, stayLabel, onConfirm } = options;
  const leaveAfterConfirm = options.leaveAfterConfirm ?? true;
  const [blockedLeave, setBlockedLeave] = useState<(() => void) | null>(null);
  /** Set once confirmed or told to leave: runs as soon as the guard is off. */
  const [exit, setExit] = useState<(() => void) | null>(null);
  usePreventRemove(shouldConfirm && exit === null, ({ repeat }) => setBlockedLeave(() => repeat));
  useEffect(() => {
    exit?.();
  }, [exit]);

  const stay = useCallback(() => setBlockedLeave(null), []);
  const ask = useCallback(() => setBlockedLeave(() => () => undefined), []);
  const leaveWith = useCallback((action: () => void) => setExit(() => action), []);
  const confirm = async () => {
    const leave = blockedLeave;
    if (leave === null) return;
    setBlockedLeave(null);
    await onConfirm?.();
    if (leaveAfterConfirm) leaveWith(leave);
  };

  return {
    dialog: {
      visible: blockedLeave !== null,
      title,
      message,
      actions: [
        { label: confirmLabel, variant: 'destructive', onPress: () => void confirm() },
        { label: stayLabel, variant: 'secondary', onPress: stay },
      ],
      onDismiss: stay,
    },
    leaveWith,
    ask,
  };
}
