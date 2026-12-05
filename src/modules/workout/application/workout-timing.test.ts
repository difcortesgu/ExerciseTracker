import { toMilliseconds } from '@shared/domain/duration';

import { DISPLAY_TICK_INTERVAL, STALE_CUE_THRESHOLD } from './workout-timing';

describe('workout timing configuration (ADR-006 §T6)', () => {
  it('redraws the player four times per second, so a cue lags at most a quarter second', () => {
    expect(toMilliseconds(DISPLAY_TICK_INTERVAL)).toBe(250);
  });

  it('treats events older than one second as stale (no cue), several ticks of slack', () => {
    expect(toMilliseconds(STALE_CUE_THRESHOLD)).toBe(1000);
    expect(toMilliseconds(STALE_CUE_THRESHOLD)).toBeGreaterThan(
      2 * toMilliseconds(DISPLAY_TICK_INTERVAL),
    );
  });
});
