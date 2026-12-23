import { aDemoTimeline, aTimedWorkStep, aTimeline } from '@test/builders/timeline.builder';
import { anEngine, at, started } from '@test/support/workout-engine';

import type { EngineState } from './engine-state';

const engine = anEngine();
const demo = aDemoTimeline();
const PLAYED = 11;

describe('progress (S3-08, A4)', () => {
  it('is 0 before the start and during the countdown', () => {
    expect(engine.progress(engine.idle(demo), at(0))).toBe(0);
    expect(engine.progress(started(engine, demo), at(4))).toBe(0);
  });

  it('adds the elapsed fraction of the running timed step', () => {
    expect(engine.progress(started(engine, demo), at(25))).toBeCloseTo(0.5 / PLAYED);
    expect(engine.progress(started(engine, demo), at(45))).toBeCloseTo(1 / PLAYED);
  });

  it('counts a rep-based step only once it is done', () => {
    expect(engine.progress(started(engine, demo), at(300))).toBeCloseTo(2 / PLAYED);
    expect(engine.progress(started(engine, demo, [['done', 300]]), at(300))).toBeCloseTo(
      3 / PLAYED,
    );
  });

  it('excludes paused time', () => {
    const paused = started(engine, demo, [['pause', 25]]);

    expect(engine.progress(paused, at(200))).toBeCloseTo(0.5 / PLAYED);
  });

  it('is 1 once completed', () => {
    const completed = started(engine, aTimeline(aTimedWorkStep({ seconds: 10 })), [['skip', 6]]);

    expect(engine.progress(completed, at(2))).toBe(1);
  });

  it('keeps the value of the end instant when ended early (Q9)', () => {
    const ended = started(engine, demo, [['end', 25]]);
    const endedWhilePaused = started(engine, demo, [
      ['pause', 25],
      ['end', 90],
    ]);

    expect(engine.progress(ended, at(400))).toBeCloseTo(0.5 / PLAYED);
    expect(engine.progress(endedWhilePaused, at(400))).toBeCloseTo(0.5 / PLAYED);
  });

  it('is 0 while running a timeline without played steps', () => {
    expect(engine.progress(started(engine, aTimeline()), at(2))).toBe(0);
  });

  it('is 0 for an ended state whose command log cannot be replayed (corrupt data)', () => {
    const ended = started(engine, demo, [['end', 25]]);
    const corrupt: EngineState = {
      ...ended,
      commandLog: [{ command: { type: 'resume' }, at: at(0) }, ...ended.commandLog],
    };

    expect(engine.progress(corrupt, at(30))).toBe(0);
  });
});
