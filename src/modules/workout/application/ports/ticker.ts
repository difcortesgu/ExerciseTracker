import { createToken } from '@shared/application/di/token';
import type { Unsubscribe } from '@shared/application/subscription';

/**
 * Port: the display ticker (ADR-002 §1, ADR-006 §T2/§T6). It only asks the session to advance to
 * `clock.now()` and redraw; a late or missed tick changes nothing but the redraw time. Adapter:
 * `IntervalTicker` (`setInterval` every `DISPLAY_TICK_INTERVAL`, `infrastructure/interval-ticker.ts`);
 * fake: `ManualTicker` (`tick()` on demand). Contract suite: `test/contracts/workout/ticker.contract.ts`.
 */
export interface Ticker {
  /** Calls `onTick` repeatedly until the returned function is called. */
  start(onTick: () => void): Unsubscribe;
}

export const TickerToken = createToken<Ticker>('workout.Ticker');
