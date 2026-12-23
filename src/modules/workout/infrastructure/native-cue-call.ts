import { err, ok, type Result } from '@shared/domain/result';

import {
  cueOutputFailed,
  type CueOutput,
  type CueOutputError,
} from '../application/workout-errors';

/**
 * Runs one native cue call and turns a throw or rejection into `workout.cueOutputFailed` (with the
 * native cause), so the cue adapters never throw (S3-13, S3-14).
 */
export async function nativeCueCall<T>(
  output: CueOutput,
  call: () => T | Promise<T>,
): Promise<Result<T, CueOutputError>> {
  try {
    return ok(await call());
  } catch (error: unknown) {
    return err(cueOutputFailed(output, error));
  }
}
