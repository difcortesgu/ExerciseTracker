import type { GetLockScreenCues } from '@modules/settings';

/**
 * Whether lock-screen cues (scheduled notifications, ADR-007 §5) are active for this workout, as
 * shown by the player (S4-19): `on` only when the settings toggle is effectively on (stored on and
 * permission granted, read through `@modules/settings` `GetLockScreenCues` at start and on every
 * return to the foreground); otherwise `off` and the player links to Settings.
 */
export type BackgroundCuesStatus = 'on' | 'off';

/** The status at start or resume; a setting that cannot be read is off (ADR-007 §5). */
export async function readBackgroundCues(
  getLockScreenCues: GetLockScreenCues,
): Promise<BackgroundCuesStatus> {
  const read = await getLockScreenCues();
  return read.ok && read.value.on ? 'on' : 'off';
}
