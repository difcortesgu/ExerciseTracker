import type { AppLifecycle, AppLifecycleState } from '@shared/application/app-lifecycle';

import { defineContract } from './contract-harness';

/**
 * What the contract needs besides the port: a way to make the app change state (the fake switches
 * on demand; the React Native adapter's test emits through the mocked `AppState`).
 */
export interface AppLifecycleFixture {
  readonly lifecycle: AppLifecycle;
  moveTo(state: AppLifecycleState): void;
}

/** Contract every `AppLifecycle` implementation honours (S3-15, ADR-006 §T9). */
export const describeAppLifecycleContract = defineContract<AppLifecycleFixture>(
  'AppLifecycle',
  (fixture) => {
    const record = () => {
      const received: AppLifecycleState[] = [];
      const unsubscribe = fixture().lifecycle.subscribe((state) => received.push(state));
      return { received, unsubscribe };
    };

    it('starts active and reports the state it moved to', () => {
      expect(fixture().lifecycle.current()).toBe('active');

      fixture().moveTo('background');

      expect(fixture().lifecycle.current()).toBe('background');
    });

    it('tells every listener about each change', () => {
      const first = record();
      const second = record();

      fixture().moveTo('background');
      fixture().moveTo('active');

      expect(first.received).toEqual(['background', 'active']);
      expect(second.received).toEqual(['background', 'active']);
    });

    it('never calls a listener with the state the app already had', () => {
      const { received } = record();

      fixture().moveTo('active');

      expect(received).toEqual([]);
    });

    it('stops calling a listener once unsubscribed; unsubscribing twice is harmless', () => {
      const { received, unsubscribe } = record();

      unsubscribe();
      unsubscribe();
      fixture().moveTo('background');

      expect(received).toEqual([]);
    });
  },
);
