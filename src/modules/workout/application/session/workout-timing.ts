import { durationConstant, type Duration } from '@shared/domain/duration';

/**
 * Timing configuration of the workout session (ADR-006 §T6). Cues are produced when
 * `advanceTo(clock.now())` runs on a display tick, so a cue lags its instant by at most one tick.
 */

/** Interval of the display `Ticker` (redraw + `advanceTo`); never changes timer state by itself. */
export const DISPLAY_TICK_INTERVAL: Duration = durationConstant(0.25);

/**
 * Events whose instant is older than this when published are **stale**: cue subscribers ignore
 * them (catch-up after the background or a stalled JS thread, S3-09, S3-15); the snapshot still
 * updates.
 */
export const STALE_CUE_THRESHOLD: Duration = durationConstant(1);
