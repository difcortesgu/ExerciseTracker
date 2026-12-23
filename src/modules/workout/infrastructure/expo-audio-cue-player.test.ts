import { describeAudioCuePlayerContract } from '@test/contracts/workout/audio-cue-player.contract';
import { failedCueOutput } from '@test/fakes/cue-output-failure';
import { expoAudio } from '@test/support/in-memory-expo-audio';

import { CUE_AUDIO_MODE, ExpoAudioCuePlayer } from './expo-audio-cue-player';

jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

const SOURCES = { shortBeep: 11, longBeep: 12 };
const FAILED = failedCueOutput('audio');

beforeEach(() => {
  expoAudio.reset();
});

describeAudioCuePlayerContract('ExpoAudioCuePlayer', () => new ExpoAudioCuePlayer(SOURCES));

describe('ExpoAudioCuePlayer', () => {
  it('ducks other audio, without background playback, and preloads both beeps (Q11)', async () => {
    await new ExpoAudioCuePlayer(SOURCES).prepare();

    expect(CUE_AUDIO_MODE).toEqual({
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    });
    expect(expoAudio.calls()).toEqual([
      { method: 'setAudioModeAsync', mode: CUE_AUDIO_MODE },
      { method: 'createAudioPlayer', playerId: 1, source: 11 },
      { method: 'createAudioPlayer', playerId: 2, source: 12 },
    ]);
  });

  it('loads the beeps once, also when prepared again', async () => {
    const player = new ExpoAudioCuePlayer(SOURCES);
    await player.prepare();
    await player.prepare();

    expect(expoAudio.calls().filter((call) => call.method === 'createAudioPlayer')).toHaveLength(2);
  });

  it('plays a beep from its start, also over the previous one', async () => {
    const player = new ExpoAudioCuePlayer(SOURCES);
    await player.prepare();
    expoAudio.reset();

    await player.play('longBeep');

    expect(expoAudio.calls()).toEqual([
      { method: 'seekTo', playerId: 2, seconds: 0 },
      { method: 'play', playerId: 2 },
    ]);
  });

  it('frees every loaded beep on release', async () => {
    const player = new ExpoAudioCuePlayer(SOURCES);
    await player.prepare();
    expoAudio.reset();

    await player.release();

    expect(expoAudio.calls()).toEqual([
      { method: 'remove', playerId: 1 },
      { method: 'remove', playerId: 2 },
    ]);
  });

  it('answers an error, never throws, when a beep is played before it was loaded', async () => {
    expect(await new ExpoAudioCuePlayer(SOURCES).play('shortBeep')).toEqual(FAILED);
  });

  it.each(['setAudioModeAsync', 'createAudioPlayer'] as const)(
    'answers an error when %s fails natively',
    async (method) => {
      expoAudio.failNext(method);

      expect(await new ExpoAudioCuePlayer(SOURCES).prepare()).toEqual(FAILED);
    },
  );

  it.each(['seekTo', 'play'] as const)(
    'answers an error when %s fails natively',
    async (method) => {
      const player = new ExpoAudioCuePlayer(SOURCES);
      await player.prepare();
      expoAudio.failNext(method);

      expect(await player.play('shortBeep')).toEqual(FAILED);
    },
  );
});
