import { describeTickerContract } from '@test/contracts/workout/ticker.contract';

import { toMilliseconds } from '@shared/domain/duration';

import { DISPLAY_TICK_INTERVAL } from '../application/session/workout-timing';

import { IntervalTicker } from './interval-ticker';

// The only place with Jest fake timers in the workout tests: the adapter wraps `setInterval`.
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describeTickerContract('IntervalTicker', () => ({
  ticker: new IntervalTicker(DISPLAY_TICK_INTERVAL),
  elapse: () => jest.advanceTimersByTime(toMilliseconds(DISPLAY_TICK_INTERVAL)),
}));

describe('IntervalTicker', () => {
  it('ticks every DISPLAY_TICK_INTERVAL (250 ms)', () => {
    const onTick = jest.fn();
    new IntervalTicker(DISPLAY_TICK_INTERVAL).start(onTick);

    jest.advanceTimersByTime(249);
    expect(onTick).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1);
    expect(onTick).toHaveBeenCalledTimes(1);
  });
});
