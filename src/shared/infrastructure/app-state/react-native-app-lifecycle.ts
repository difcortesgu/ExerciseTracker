import type { AppLifecycle, AppLifecycleState } from '@shared/application/app-lifecycle';
import type { Unsubscribe } from '@shared/application/subscription';

/** The part of React Native's `AppState` the adapter uses (the native boundary in tests). */
export interface AppStateSource {
  /** React Native reports `null` / `undefined` before the first state is known. */
  readonly currentState: string | null | undefined;
  addEventListener(type: 'change', listener: (status: string) => void): { remove(): void };
}

/** Only "active" is the foreground; Android "inactive" and anything else count as background. */
const lifecycleStateOf = (status: string | null | undefined): AppLifecycleState =>
  status === 'active' ? 'active' : 'background';

/**
 * **Adapter**: the `AppLifecycle` port over React Native `AppState` (S3-15, ADR-006 §T9). Each
 * subscriber hears only real changes (inactive → background is one change).
 */
export class ReactNativeAppLifecycle implements AppLifecycle {
  constructor(private readonly appState: AppStateSource) {}

  current(): AppLifecycleState {
    return lifecycleStateOf(this.appState.currentState);
  }

  subscribe(listener: (state: AppLifecycleState) => void): Unsubscribe {
    let last = this.current();
    const subscription = this.appState.addEventListener('change', (status) => {
      const next = lifecycleStateOf(status);
      if (next === last) return;
      last = next;
      listener(next);
    });
    let subscribed = true;
    return () => {
      if (subscribed) subscription.remove();
      subscribed = false;
    };
  }
}
