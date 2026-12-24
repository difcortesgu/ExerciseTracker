import type { Ticker } from '@modules/workout/application/ports/ticker';

import { defineContract } from '../contract-harness';

/**
 * What the contract needs besides the port: `elapse()` lets one tick interval pass (the
 * `ManualTicker` ticks; the interval adapter's test advances Jest's fake timers by
 * `DISPLAY_TICK_INTERVAL`).
 */
export interface TickerFixture {
  readonly ticker: Ticker;
  elapse(): void;
}

/** Contract every `Ticker` implementation honours (S3-11, ADR-006 §T2). */
export const describeTickerContract = defineContract<TickerFixture>('Ticker', (fixture) => {
  const elapse = (times: number) => {
    Array.from({ length: times }).forEach(() => fixture().elapse());
  };

  it('does not tick before an interval has passed', () => {
    const onTick = jest.fn();

    fixture().ticker.start(onTick);

    expect(onTick).not.toHaveBeenCalled();
  });

  it('ticks once per interval while started', () => {
    const onTick = jest.fn();
    fixture().ticker.start(onTick);

    elapse(3);

    expect(onTick).toHaveBeenCalledTimes(3);
  });

  it('stops ticking once unsubscribed; unsubscribing twice is harmless', () => {
    const onTick = jest.fn();
    const stop = fixture().ticker.start(onTick);
    elapse(1);

    stop();
    stop();
    elapse(2);

    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it('keeps separate starts independent', () => {
    const first = jest.fn();
    const second = jest.fn();
    const stopFirst = fixture().ticker.start(first);
    fixture().ticker.start(second);

    stopFirst();
    elapse(2);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(2);
  });
});
