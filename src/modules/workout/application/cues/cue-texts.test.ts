import {
  aRepsWorkStep,
  aRestTimelineStep,
  aTimedWorkStep,
  aTimelineExercise,
} from '@test/builders/timeline.builder';

import type { CountdownStep } from '../../domain/timeline';
import { PRE_START_COUNTDOWN } from '../../domain/workout-constants';

import { CUE_TEXTS, stepStartedText } from './cue-texts';

const pushups = aTimedWorkStep({ seconds: 40 });
const squats = aRepsWorkStep({ exercise: aTimelineExercise('squats', 'Squats'), reps: 12 });
const countdown: CountdownStep = { kind: 'countdown', duration: PRE_START_COUNTDOWN };

describe('cue texts (A6, the only place with cue wording)', () => {
  it.each([
    ['a timed work step', pushups, null, 'Pushups, 40 seconds'],
    ['a one-second step', aTimedWorkStep({ seconds: 1 }), null, 'Pushups, 1 second'],
    ['a rep-based step', squats, null, 'Squats, 12 reps'],
    ['an "until done" step', { ...squats, reps: null }, null, 'Squats, until done'],
    ['a rest before an exercise', aRestTimelineStep(), squats, 'Rest. Next: Squats'],
    ['a rest before a rest', aRestTimelineStep(), aRestTimelineStep(), 'Rest. Next: Rest'],
    ['the last rest', aRestTimelineStep(), null, 'Rest'],
    ['the lead-in countdown', countdown, pushups, 'Get ready. First: Pushups'],
    ['a lead-in with nothing after it', countdown, null, 'Get ready'],
  ] as const)('announces %s', (_case, step, next, text) => {
    expect(stepStartedText(step, next)).toBe(text);
  });

  it('has the pause, resume and completion wording', () => {
    expect(CUE_TEXTS).toEqual({
      paused: 'Paused',
      resumed: 'Go',
      workoutComplete: 'Workout complete',
    });
  });
});
