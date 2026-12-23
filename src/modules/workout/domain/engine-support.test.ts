import { toSeconds } from '@shared/domain/duration';
import { aDemoTimeline } from '@test/builders/timeline.builder';
import { anEngine, at } from '@test/support/workout-engine';

import {
  activeTime,
  millisecondsOf,
  notBefore,
  requireActiveRun,
  stepAt,
  timeBetween,
} from './engine-support';

describe('engine time support (S3-06)', () => {
  it('never produces a negative duration', () => {
    expect(toSeconds(timeBetween(at(10), at(4)))).toBe(0);
    expect(toSeconds(millisecondsOf(-5))).toBe(0);
    expect(toSeconds(timeBetween(at(4), at(10.5)))).toBe(6.5);
  });

  it('keeps the later of now and the observed instant', () => {
    expect(notBefore(at(3), at(5))).toBe(at(5));
    expect(notBefore(at(7), at(5))).toBe(at(7));
    expect(notBefore(at(7), null)).toBe(at(7));
  });

  it('measures a run without its pauses', () => {
    const run = { stepIndex: 1, startedAt: at(5), pausedFor: millisecondsOf(10_000) };

    expect(toSeconds(activeTime(run, at(20)))).toBe(5);
  });

  it('treats a run outside its timeline as a bug', () => {
    expect(() => stepAt(aDemoTimeline(), 12)).toThrow(/no step 12/);
  });

  it('treats asking an idle state for its run as a bug', () => {
    expect(() => requireActiveRun(anEngine().idle(aDemoTimeline()), at(0))).toThrow(/idle/);
  });
});
