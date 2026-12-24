import type { Logger } from '@shared/application/logger';

import type { AudioCuePlayer } from '../ports/audio-cue-player';
import type { SpeechSynthesizer } from '../ports/speech-synthesizer';
import type { WorkoutNotice } from '../session/workout-snapshot';

/**
 * Readies the cue outputs before a workout starts (S3-13, S3-17): beeps preloaded (so the first
 * beep is not late) and the voice checked. Nothing here blocks the workout: a failure becomes a
 * non-blocking notice, and the beeps and vibration keep working without a voice.
 */
export async function prepareCueOutputs(
  audio: AudioCuePlayer,
  speech: SpeechSynthesizer,
  logger: Logger,
): Promise<readonly WorkoutNotice[]> {
  const [prepared, voice] = await Promise.all([audio.prepare(), speech.isAvailable()]);
  const notices: WorkoutNotice[] = [];
  if (!prepared.ok) {
    logger.warn('The workout sounds could not be prepared.', { code: prepared.error.code });
    notices.push('soundUnavailable');
  }
  if (!voice.ok) {
    logger.warn('The voice cue availability could not be checked.', { code: voice.error.code });
  }
  if (!voice.ok || !voice.value) notices.push('voiceUnavailable');
  return Object.freeze(notices);
}
