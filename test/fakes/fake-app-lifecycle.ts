import type { AppLifecycle, AppLifecycleState } from '@shared/application/app-lifecycle';
import type { Unsubscribe } from '@shared/application/subscription';

type Listener = (state: AppLifecycleState) => void;

/**
 * Fake `AppLifecycle` (S3-15): the app's state changes only when a test calls `moveTo`; listeners
 * hear only real changes. Passes the `AppLifecycle` contract suite.
 */
export class FakeAppLifecycle implements AppLifecycle {
  private readonly listeners = new Set<Listener>();

  constructor(private state: AppLifecycleState = 'active') {}

  current(): AppLifecycleState {
    return this.state;
  }

  subscribe(listener: (state: AppLifecycleState) => void): Unsubscribe {
    const registration: Listener = (state) => listener(state);
    this.listeners.add(registration);
    return () => {
      this.listeners.delete(registration);
    };
  }

  get listenerCount(): number {
    return this.listeners.size;
  }

  /** Test helper: the app moves to `state` (no call when it already is there). */
  moveTo(state: AppLifecycleState): void {
    if (state === this.state) return;
    this.state = state;
    [...this.listeners].forEach((listener) => listener(state));
  }
}
