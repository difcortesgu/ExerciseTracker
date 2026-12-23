import {
  cueOutputFailed,
  type CueOutput,
  type CueOutputError,
} from '@modules/workout/application/workout-errors';

export type { CueOutput };

/** The error the recording cue fakes answer for an arranged failure (no native cause). */
export const cueOutputFailure = (output: CueOutput): CueOutputError => cueOutputFailed(output);

/**
 * What an adapter answers when its native call fails: the `workout.cueOutputFailed` error for
 * `output`, with whatever native cause it kept for the log.
 */
export const failedCueOutput = (output: CueOutput) => ({
  ok: false,
  error: expect.objectContaining({
    code: 'workout.cueOutputFailed',
    details: expect.objectContaining({ output }),
  }),
});
