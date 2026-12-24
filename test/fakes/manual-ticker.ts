import type { Ticker } from '@modules/workout/application/ports/ticker';
import type { Unsubscribe } from '@shared/application/subscription';

type OnTick = () => void;

/**
 * Fake `Ticker` (S3-11): ticks only when a test calls `tick()`, so session tests decide exactly
 * when the display advances (no real timers). Passes the `Ticker` contract suite.
 */
export class ManualTicker implements Ticker {
  private readonly subscriptions = new Set<OnTick>();
  private starts = 0;

  start(onTick: () => void): Unsubscribe {
    const subscription: OnTick = () => onTick();
    this.subscriptions.add(subscription);
    this.starts += 1;
    return () => {
      this.subscriptions.delete(subscription);
    };
  }

  get isRunning(): boolean {
    return this.subscriptions.size > 0;
  }

  get startCount(): number {
    return this.starts;
  }

  /** Test helper: one display tick for every running subscription. */
  tick(): void {
    [...this.subscriptions].forEach((onTick) => onTick());
  }
}
