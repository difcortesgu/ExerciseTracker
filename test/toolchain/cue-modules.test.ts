/**
 * Proves that the Sprint 3 cue packages load in Jest without a native runtime, so the workout
 * infrastructure adapters (S3-13, S3-14) are tested against a mocked native boundary (ADR-006 §T5):
 * `expo-speech` (voice cues), `expo-haptics` (vibration) and `expo-keep-awake` (screen on) run on
 * jest-expo's automatic native-module mocks; `expo-audio` (beeps) needs the in-memory stand-in
 * `@test/support/in-memory-expo-audio`, mocked per test file like `expo-file-system`.
 */
import { expoAudio } from '@test/support/in-memory-expo-audio';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Speech from 'expo-speech';

jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

const KEEP_AWAKE_TAG = 'toolchain-test';
const BEEP_ASSET = 1;

beforeEach(() => {
  expoAudio.reset();
});

describe('expo-audio in Jest', () => {
  it('cannot load on the jest-expo automock alone (why the in-memory stand-in exists)', () => {
    expect(() => jest.requireActual('expo-audio')).toThrow(TypeError);
  });

  it('plays a rewound beep and sets the ducking audio mode through the stand-in (Q11)', async () => {
    await setAudioModeAsync({ interruptionMode: 'duckOthers', shouldPlayInBackground: false });
    const player = createAudioPlayer(BEEP_ASSET);
    await player.seekTo(0);
    player.play();

    expect(expoAudio.calls()).toEqual([
      {
        method: 'setAudioModeAsync',
        mode: { interruptionMode: 'duckOthers', shouldPlayInBackground: false },
      },
      { method: 'createAudioPlayer', playerId: 1, source: BEEP_ASSET },
      { method: 'seekTo', playerId: 1, seconds: 0 },
      { method: 'play', playerId: 1 },
    ]);
  });

  it('throws from the stand-in when a failure is requested, so adapters can map it to an error', () => {
    const player = createAudioPlayer(BEEP_ASSET);
    expoAudio.failNext('play');

    expect(() => player.play()).toThrow('expo-audio play failed (simulated).');
  });
});

describe('expo-speech, expo-haptics and expo-keep-awake on the jest-expo mocks', () => {
  it('speaks and stops without a native speech engine', async () => {
    expect(() => Speech.speak('Rest. Next: Squats', { language: 'en-US' })).not.toThrow();
    await expect(Speech.stop()).resolves.toBeUndefined();
  });

  it('resolves the haptic impact and notification calls', async () => {
    await expect(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)).resolves.toBeUndefined();
    await expect(
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    ).resolves.toBeUndefined();
  });

  it('activates and releases keep-awake with a named tag', async () => {
    await expect(activateKeepAwakeAsync(KEEP_AWAKE_TAG)).resolves.toBeUndefined();
    await expect(deactivateKeepAwake(KEEP_AWAKE_TAG)).resolves.toBeUndefined();
  });
});
