import { toSeconds } from '@shared/domain/duration';
import { seconds } from '@test/builders/builder-support';
import {
  aRepsWorkStep,
  aRestTimelineStep,
  aRound,
  aTimedWorkStep,
} from '@test/builders/timeline.builder';

import { createTimeline, stepAfter, type PlayedStep } from './timeline';
import { PRE_START_COUNTDOWN } from './workout-constants';

const pushups = aTimedWorkStep({ rounds: [aRound('circuit', 1, 3)], path: [0, 0] });
const rest = aRestTimelineStep({ restOrigin: 'betweenRounds' });
const squats = aRepsWorkStep({ set: { number: 2, of: 4 } });

describe('createTimeline (S3-04)', () => {
  it('starts with the lead-in countdown of PRE_START_COUNTDOWN (Q4)', () => {
    const timeline = createTimeline([pushups]);

    expect(timeline.steps[0]).toEqual({ kind: 'countdown', duration: PRE_START_COUNTDOWN });
    expect(toSeconds(PRE_START_COUNTDOWN)).toBe(5);
  });

  it('keeps every played step in order with its origin, after the countdown', () => {
    const timeline = createTimeline([pushups, rest, squats]);

    expect(timeline.steps.slice(1)).toEqual([pushups, rest, squats]);
    expect(timeline.steps[1]).toBe(pushups);
  });

  it('accepts another lead-in length', () => {
    expect(createTimeline([pushups], seconds(10)).steps[0]?.duration).toEqual(seconds(10));
  });

  it('is immutable', () => {
    const timeline = createTimeline([pushups]);

    expect(Object.isFrozen(timeline)).toBe(true);
    expect(Object.isFrozen(timeline.steps)).toBe(true);
    expect(Object.isFrozen(timeline.steps[0])).toBe(true);
  });

  it('does not share the caller list', () => {
    const steps: PlayedStep[] = [pushups];
    const timeline = createTimeline(steps);

    steps.push(squats);

    expect(timeline.steps).toHaveLength(2);
  });

  it('gives an empty step list only the countdown', () => {
    expect(createTimeline([]).steps).toHaveLength(1);
  });
});

describe('stepAfter (S3-04, "Next: …")', () => {
  const timeline = createTimeline([pushups, rest, squats]);

  it('returns the following step', () => {
    expect(stepAfter(timeline, 0)).toBe(pushups);
    expect(stepAfter(timeline, 2)).toBe(squats);
  });

  it('returns null after the last step', () => {
    expect(stepAfter(timeline, 3)).toBeNull();
  });

  it('never returns the countdown', () => {
    const shown = timeline.steps.map((_, index) => stepAfter(timeline, index));

    expect(shown.map((step) => step?.kind)).not.toContain('countdown');
  });
});
