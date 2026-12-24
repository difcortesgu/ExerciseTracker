import { durationConstant, type Duration } from '@shared/domain/duration';

/**
 * Named defaults of the workout player (Sprint 3, user decisions 2026-12-05, ADR-006). Settings
 * may make some of them configurable in Sprint 6; until then they are never literals elsewhere.
 */

/** Length of the lead-in "Get ready" countdown step (Q4); skippable with Skip. */
export const PRE_START_COUNTDOWN: Duration = durationConstant(5);

/** The last part of a timed step in which a `CountdownTick` is emitted per whole second (A6). */
export const COUNTDOWN_TICK_WINDOW: Duration = durationConstant(3);

/** Back within this time of a step's start goes to the previous step; later it restarts (Q7). */
export const BACK_RESTART_THRESHOLD: Duration = durationConstant(3);

/** Largest reps value a set log accepts (S3-10). */
export const MAX_LOGGED_REPS = 999;

/** RPE scale (Q10): optional, from `RPE_MIN` to `RPE_MAX` in steps of `RPE_STEP`. */
export const RPE_MIN = 1;
export const RPE_MAX = 10;
export const RPE_STEP = 0.5;

/** A journal older than this is not resumed but offered for saving as ended early (Q6). */
export const RESUME_LIMIT: Duration = durationConstant(12 * 60 * 60);

/** Lock-screen notifications scheduled when the app goes to the background (Q8). */
export const NOTIFICATION_WINDOW = 50;
