import { AndroidImportance, setNotificationChannelAsync } from 'expo-notifications';

/** The app's one notification channel (lock-screen workout cues, ADR-007 §5). */
export const WORKOUT_CUES_CHANNEL_ID = 'workout-cues';

const CHANNEL_NAME = 'Workout cues';
/** Short-long-short buzz so a cue is felt in a pocket. */
const VIBRATION_PATTERN = [0, 250, 150, 250];

/**
 * The high-importance channel shared by the scheduler and the permission adapters (S4-12): created
 * once before the first notification and before the permission dialog (Android 13+ shows it only
 * once a channel exists). A failed creation is tried again on the next use. Rejects on failure;
 * the adapters turn that into their explicit results.
 */
export class ExpoNotificationChannel {
  private created: Promise<void> | null = null;

  ensure(): Promise<void> {
    this.created ??= setNotificationChannelAsync(WORKOUT_CUES_CHANNEL_ID, {
      name: CHANNEL_NAME,
      importance: AndroidImportance.HIGH,
      // No `sound` key: Android takes a channel sound string as a custom raw resource name, so
      // 'default' is a missing file (and breaks channel creation in Expo Go); omitted means the
      // system default notification sound.
      enableVibrate: true,
      vibrationPattern: VIBRATION_PATTERN,
    }).then(
      () => undefined,
      (error: unknown) => {
        this.created = null;
        throw error;
      },
    );
    return this.created;
  }
}
