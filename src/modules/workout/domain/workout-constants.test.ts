import { toSeconds } from '@shared/domain/duration';

import {
  BACK_RESTART_THRESHOLD,
  COUNTDOWN_TICK_WINDOW,
  MAX_LOGGED_REPS,
  PRE_START_COUNTDOWN,
  RPE_MAX,
  RPE_MIN,
  RPE_STEP,
} from './workout-constants';

describe('workout constants (user decisions 2026-12-05)', () => {
  it('starts every workout with a 5 s "Get ready" countdown (Q4)', () => {
    expect(toSeconds(PRE_START_COUNTDOWN)).toBe(5);
  });

  it('beeps 3-2-1 in the last 3 s of a timed step (A6)', () => {
    expect(toSeconds(COUNTDOWN_TICK_WINDOW)).toBe(3);
  });

  it('restarts the current step on Back once it has run 3 s (Q7)', () => {
    expect(toSeconds(BACK_RESTART_THRESHOLD)).toBe(3);
  });

  it('accepts RPE from 1 to 10 in steps of 0.5 (Q10)', () => {
    expect([RPE_MIN, RPE_MAX, RPE_STEP]).toEqual([1, 10, 0.5]);
  });

  it('caps logged reps at a whole number', () => {
    expect(Number.isInteger(MAX_LOGGED_REPS)).toBe(true);
    expect(MAX_LOGGED_REPS).toBe(999);
  });
});
