/**
 * Android notification permission (ADR-007 §5), an explicit state instead of an exception:
 * - `granted`: notifications may be posted;
 * - `denied`: not granted, but the system dialog may still be shown again;
 * - `blocked`: not granted and the system will not ask again (only Android settings can change it).
 *
 * In the shared kernel because the settings rule "lock-screen cues are on only when stored on and
 * granted" (settings domain) and the `NotificationPermission` port (shared application) both use it.
 */
export type NotificationPermissionState = 'granted' | 'denied' | 'blocked';
