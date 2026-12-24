import { at } from '@test/support/workout-engine';

import { isStaleEvent } from './stale-events';
import { STALE_CUE_THRESHOLD } from '../session/workout-timing';

describe('isStaleEvent', () => {
  it('is stale only when older than the threshold at delivery', () => {
    const event = { at: at(5) };

    expect(isStaleEvent(event, { now: at(5) }, STALE_CUE_THRESHOLD)).toBe(false);
    expect(isStaleEvent(event, { now: at(6) }, STALE_CUE_THRESHOLD)).toBe(false);
    expect(isStaleEvent(event, { now: at(6.001) }, STALE_CUE_THRESHOLD)).toBe(true);
  });
});
