import { describeTickerContract } from '@test/contracts/workout/ticker.contract';

import { ManualTicker } from './manual-ticker';

describeTickerContract('ManualTicker', () => {
  const ticker = new ManualTicker();
  return { ticker, elapse: () => ticker.tick() };
});

describe('ManualTicker', () => {
  it('tells whether anything is ticking', () => {
    const ticker = new ManualTicker();
    expect(ticker.isRunning).toBe(false);

    const stop = ticker.start(() => undefined);
    expect(ticker.isRunning).toBe(true);

    stop();
    expect(ticker.isRunning).toBe(false);
  });

  it('counts how often it was started', () => {
    const ticker = new ManualTicker();

    ticker.start(() => undefined)();
    ticker.start(() => undefined);

    expect(ticker.startCount).toBe(2);
  });
});
