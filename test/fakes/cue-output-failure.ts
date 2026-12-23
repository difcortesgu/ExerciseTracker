import type { CueOutputError } from '@modules/workout/application/workout-errors';
import { domainError } from '@shared/domain/domain-error';

/** The cue outputs of the workout player (`details.output` of `workout.cueOutputFailed`). */
export type CueOutput = 'audio' | 'speech' | 'haptics' | 'keepAwake';

/** The error the recording cue fakes answer when told to fail (test helper). */
export const cueOutputFailure = (output: CueOutput): CueOutputError =>
  domainError('workout.cueOutputFailed', `The ${output} cue could not be played.`, { output });
