import { createToken } from './di/token';
import type { Unsubscribe } from './subscription';

/** Whether the app is in the foreground; Android "inactive" counts as `background`. */
export type AppLifecycleState = 'active' | 'background';

/**
 * Port: foreground / background changes of the app (S3-15, ADR-006 §T9). In the shared kernel
 * because Sprint 4 reuses it for notifications and session persistence. Adapter: React Native
 * `AppState` (`shared/infrastructure/app-state/react-native-app-lifecycle.ts`); tests use
 * `FakeAppLifecycle` (`test/fakes`), which switches state on demand. Both pass the same contract
 * suite (`test/contracts/app-lifecycle.contract.ts`).
 */
export interface AppLifecycle {
  /** The state now. */
  current(): AppLifecycleState;
  /** Calls `listener` on every change (never with the state it already had). */
  subscribe(listener: (state: AppLifecycleState) => void): Unsubscribe;
}

export const AppLifecycleToken = createToken<AppLifecycle>('shared.AppLifecycle');
