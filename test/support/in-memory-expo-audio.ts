/**
 * In-memory stand-in for the native `expo-audio` module (Sprint 3, S3-13, ADR-006 §T5).
 *
 * jest-expo's automatic native-module mock is not enough for `expo-audio`: the package patches
 * `AudioPlayer.prototype` when it is imported, and the automock has no `AudioPlayer` class, so the
 * import itself throws. Every test that imports `expo-audio` directly or through the composition
 * root mocks exactly this boundary (as with `expo-file-system` and `expo-image-picker`):
 *
 *   jest.mock('expo-audio', () =>
 *     jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
 *       '@test/support/in-memory-expo-audio',
 *     ),
 *   );
 *
 * It mimics only what the beep adapter relies on: players created from a bundled asset, `play`,
 * `seekTo` (rewind before replaying), `remove` (release), and `setAudioModeAsync`. Calls are
 * recorded in order; call `expoAudio.reset()` in `beforeEach`. Make the next call fail with
 * `expoAudio.failNext(method)` to test that the adapter returns an error instead of throwing.
 */

type AudioSourceLike = string | number | null | Readonly<Record<string, unknown>>;

type AudioModeLike = Readonly<Record<string, unknown>>;

type FailingMethod = 'createAudioPlayer' | 'play' | 'seekTo' | 'setAudioModeAsync';

export type RecordedAudioCall =
  | {
      readonly method: 'createAudioPlayer';
      readonly playerId: number;
      readonly source: AudioSourceLike;
    }
  | { readonly method: 'play' | 'remove'; readonly playerId: number }
  | { readonly method: 'seekTo'; readonly playerId: number; readonly seconds: number }
  | { readonly method: 'setAudioModeAsync'; readonly mode: AudioModeLike };

const calls: RecordedAudioCall[] = [];
const failures = new Set<FailingMethod>();
let nextPlayerId = 1;

function failIfRequested(method: FailingMethod): void {
  if (failures.delete(method)) {
    throw new Error(`expo-audio ${method} failed (simulated).`);
  }
}

/** The part of `AudioPlayer` the adapter uses. */
export interface InMemoryAudioPlayer {
  readonly id: number;
  play(): void;
  seekTo(seconds: number): Promise<void>;
  remove(): void;
}

export function createAudioPlayer(source: AudioSourceLike = null): InMemoryAudioPlayer {
  failIfRequested('createAudioPlayer');
  const playerId = nextPlayerId++;
  calls.push({ method: 'createAudioPlayer', playerId, source });
  return {
    id: playerId,
    play: () => {
      failIfRequested('play');
      calls.push({ method: 'play', playerId });
    },
    seekTo: async (seconds) => {
      failIfRequested('seekTo');
      calls.push({ method: 'seekTo', playerId, seconds });
    },
    remove: () => {
      calls.push({ method: 'remove', playerId });
    },
  };
}

export async function setAudioModeAsync(mode: AudioModeLike): Promise<void> {
  failIfRequested('setAudioModeAsync');
  calls.push({ method: 'setAudioModeAsync', mode });
}

/** Test controls (not part of the `expo-audio` API). */
export const expoAudio = Object.freeze({
  calls: (): readonly RecordedAudioCall[] => [...calls],
  failNext: (method: FailingMethod): void => {
    failures.add(method);
  },
  reset: (): void => {
    calls.length = 0;
    failures.clear();
    nextPlayerId = 1;
  },
});
