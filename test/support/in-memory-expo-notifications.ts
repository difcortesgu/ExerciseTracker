/**
 * In-memory stand-in for the native `expo-notifications` module (S4-12, ADR-007 §5). Tests that
 * import the notification adapters (directly or through the composition root) mock exactly this
 * boundary:
 *
 *   jest.mock('expo-notifications', () =>
 *     jest.requireActual<typeof import('@test/support/in-memory-expo-notifications')>(
 *       '@test/support/in-memory-expo-notifications',
 *     ),
 *   );
 *
 * Like the native module, a failing call rejects (it never throws synchronously). It mimics
 * only what the adapters use: one channel, date-triggered requests, cancelling and
 * dismissing, and the permission (Android: `granted`, or `denied` with or without `canAskAgain`;
 * Android 13+ shows the dialog only once a channel exists). Control it through
 * `expoNotifications` and call `expoNotifications.reset()` in `beforeEach`.
 */

export enum AndroidImportance {
  DEFAULT = 5,
  HIGH = 6,
}

export enum SchedulableTriggerInputTypes {
  DATE = 'date',
}

type Method =
  | 'setNotificationChannelAsync'
  | 'scheduleNotificationAsync'
  | 'cancelAllScheduledNotificationsAsync'
  | 'dismissAllNotificationsAsync'
  | 'getPermissionsAsync'
  | 'requestPermissionsAsync';

interface PermissionLike {
  readonly status: 'granted' | 'denied' | 'undetermined';
  readonly granted: boolean;
  readonly canAskAgain: boolean;
}

interface RequestLike {
  readonly content: { readonly title: string; readonly body: string; readonly sound?: unknown };
  readonly trigger: { readonly type: string; readonly date: number; readonly channelId?: string };
}

const permissionOf = (status: PermissionLike['status'], canAskAgain: boolean): PermissionLike => ({
  status,
  granted: status === 'granted',
  canAskAgain,
});

interface StandInState {
  calls: Method[];
  readonly failures: Set<Method>;
  readonly channels: Map<string, Readonly<Record<string, unknown>>>;
  requests: RequestLike[];
  delivered: number;
  permission: PermissionLike;
  dialogAnswer: 'granted' | 'denied';
  /** While set, `scheduleNotificationAsync` resolves only once it settles (`holdSchedules`). */
  scheduleGate: Promise<void> | null;
}

const state: StandInState = {
  calls: [],
  failures: new Set(),
  channels: new Map(),
  requests: [],
  delivered: 0,
  permission: permissionOf('undetermined', true),
  dialogAnswer: 'granted',
  scheduleGate: null,
};

function call(method: Method): void {
  state.calls.push(method);
  if (state.failures.delete(method))
    throw new Error(`expo-notifications ${method} failed (simulated).`);
}

/** Test controls of the stand-in. */
export const expoNotifications = {
  reset(): void {
    state.calls = [];
    state.failures.clear();
    state.channels.clear();
    state.requests = [];
    state.delivered = 0;
    state.permission = permissionOf('undetermined', true);
    state.dialogAnswer = 'granted';
    state.scheduleGate = null;
  },
  get calls(): readonly Method[] {
    return state.calls;
  },
  get channels(): ReadonlyMap<string, Readonly<Record<string, unknown>>> {
    return state.channels;
  },
  get requests(): readonly RequestLike[] {
    return state.requests;
  },
  get delivered(): number {
    return state.delivered;
  },
  failNext(method: Method): void {
    state.failures.add(method);
  },
  /** The permission as Android reports it now. */
  setPermission(status: PermissionLike['status'], canAskAgain = true): void {
    state.permission = permissionOf(status, canAskAgain);
  },
  /** What the user taps in the system dialog; after a denial Android may stop asking. */
  answerDialogWith(answer: 'granted' | 'denied'): void {
    state.dialogAnswer = answer;
  },
  /**
   * `scheduleNotificationAsync` calls are recorded at once but resolve only after the returned
   * `release()`: shows whether an adapter waits for one call before issuing the next.
   */
  holdSchedules(): () => void {
    let release = (): void => undefined;
    state.scheduleGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    return () => {
      state.scheduleGate = null;
      release();
    };
  },
  /** A notification was shown (dismissed by `dismissAllNotificationsAsync`). */
  deliver(): void {
    state.delivered += 1;
  },
};

export async function setNotificationChannelAsync(
  id: string,
  channel: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  call('setNotificationChannelAsync');
  state.channels.set(id, channel);
  return { id, ...channel };
}

export async function scheduleNotificationAsync(request: RequestLike): Promise<string> {
  call('scheduleNotificationAsync');
  state.requests.push(request);
  await state.scheduleGate;
  return `request-${state.requests.length}`;
}

export async function cancelAllScheduledNotificationsAsync(): Promise<void> {
  call('cancelAllScheduledNotificationsAsync');
  state.requests = [];
}

export async function dismissAllNotificationsAsync(): Promise<void> {
  call('dismissAllNotificationsAsync');
  state.delivered = 0;
}

export async function getPermissionsAsync(): Promise<PermissionLike> {
  call('getPermissionsAsync');
  return state.permission;
}

export async function requestPermissionsAsync(): Promise<PermissionLike> {
  call('requestPermissionsAsync');
  const canShowDialog = state.channels.size > 0 && state.permission.canAskAgain;
  if (canShowDialog && !state.permission.granted) {
    state.permission = permissionOf(state.dialogAnswer, true);
  }
  return state.permission;
}
