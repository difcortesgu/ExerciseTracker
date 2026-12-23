import { cueOutputFailure } from './cue-output-failure';

describe('cueOutputFailure', () => {
  it('is the workout.cueOutputFailed error naming the output', () => {
    expect(cueOutputFailure('speech')).toEqual({
      code: 'workout.cueOutputFailed',
      message: 'The speech cue could not be played.',
      details: { output: 'speech' },
    });
  });
});
