import type { Unsubscribe } from '@shared/application/subscription';
import { toMilliseconds, type Duration } from '@shared/domain/duration';

import type { Ticker } from '../application/ports/ticker';

/**
 * **Adapter**: the display `Ticker` over `setInterval` (S3-11, ADR-006 §T2). It only calls back;
 * the session reads the time from the `Clock`, so a late or missed tick changes nothing but the
 * redraw time.
 */
export class IntervalTicker implements Ticker {
  constructor(private readonly interval: Duration) {}

  start(onTick: () => void): Unsubscribe {
    const handle = setInterval(onTick, toMilliseconds(this.interval));
    return () => {
      clearInterval(handle);
    };
  }
}
