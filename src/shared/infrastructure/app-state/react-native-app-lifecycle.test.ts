import { describeAppLifecycleContract } from '@test/contracts/app-lifecycle.contract';

import { ReactNativeAppLifecycle, type AppStateSource } from './react-native-app-lifecycle';

type StatusListener = (status: string) => void;

/** Stand-in for React Native's `AppState` (the mocked native boundary). */
class FakeAppState implements AppStateSource {
  private readonly listeners = new Set<StatusListener>();
  removals = 0;

  constructor(public currentState: string | null = 'active') {}

  addEventListener(_type: 'change', listener: StatusListener) {
    this.listeners.add(listener);
    return {
      remove: () => {
        this.removals += 1;
        this.listeners.delete(listener);
      },
    };
  }

  emit(status: string): void {
    this.currentState = status;
    [...this.listeners].forEach((listener) => listener(status));
  }
}

describeAppLifecycleContract('ReactNativeAppLifecycle', () => {
  const appState = new FakeAppState();
  return {
    lifecycle: new ReactNativeAppLifecycle(appState),
    moveTo: (state) => appState.emit(state),
  };
});

describe('ReactNativeAppLifecycle', () => {
  it('counts Android "inactive" and any other status as background', () => {
    expect(new ReactNativeAppLifecycle(new FakeAppState('inactive')).current()).toBe('background');
    expect(new ReactNativeAppLifecycle(new FakeAppState('unknown')).current()).toBe('background');
    expect(new ReactNativeAppLifecycle(new FakeAppState(null)).current()).toBe('background');
  });

  it('reports inactive followed by background as one change', () => {
    const appState = new FakeAppState();
    const received: string[] = [];
    new ReactNativeAppLifecycle(appState).subscribe((state) => received.push(state));

    appState.emit('inactive');
    appState.emit('background');
    appState.emit('active');

    expect(received).toEqual(['background', 'active']);
  });

  it('removes the native subscription once, however often it is unsubscribed', () => {
    const appState = new FakeAppState();
    const unsubscribe = new ReactNativeAppLifecycle(appState).subscribe(() => undefined);

    unsubscribe();
    unsubscribe();

    expect(appState.removals).toBe(1);
  });
});
