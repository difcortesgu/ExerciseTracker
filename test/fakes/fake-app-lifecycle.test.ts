import { describeAppLifecycleContract } from '@test/contracts/app-lifecycle.contract';

import { FakeAppLifecycle } from './fake-app-lifecycle';

describeAppLifecycleContract('FakeAppLifecycle', () => {
  const lifecycle = new FakeAppLifecycle();
  return { lifecycle, moveTo: (state) => lifecycle.moveTo(state) };
});

describe('FakeAppLifecycle', () => {
  it('can start in the background', () => {
    expect(new FakeAppLifecycle('background').current()).toBe('background');
  });

  it('counts its listeners, so tests see that a session unsubscribed', () => {
    const lifecycle = new FakeAppLifecycle();
    const unsubscribe = lifecycle.subscribe(() => undefined);

    expect(lifecycle.listenerCount).toBe(1);
    unsubscribe();
    expect(lifecycle.listenerCount).toBe(0);
  });
});
