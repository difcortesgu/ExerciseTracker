/**
 * Whether lock-screen cues (scheduled notifications, ADR-007 §5) are active for this workout, as
 * shown by the player (S4-19): `on` only when the settings toggle is effectively on (stored on and
 * permission granted, read through `@modules/settings` `GetLockScreenCues` at start and on every
 * return to the foreground); otherwise `off` and the player links to Settings. Core-dev adds
 * `backgroundCues: BackgroundCuesStatus` to `WorkoutSnapshot` (S4-13).
 */
export type BackgroundCuesStatus = 'on' | 'off';
