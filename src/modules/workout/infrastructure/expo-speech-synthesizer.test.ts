import { describeSpeechSynthesizerContract } from '@test/contracts/workout/speech-synthesizer.contract';
import { failedCueOutput } from '@test/fakes/cue-output-failure';
import * as Speech from 'expo-speech';

import { CUE_VOICE_LANGUAGE } from './cue-voice-config';
import { ExpoSpeechSynthesizer } from './expo-speech-synthesizer';

// Mocked native boundary: the speech engine.
jest.mock('expo-speech', () => ({
  ...jest.requireActual<typeof import('expo-speech')>('expo-speech'),
  speak: jest.fn(),
  stop: jest.fn(() => Promise.resolve()),
  getAvailableVoicesAsync: jest.fn(() => Promise.resolve([])),
}));

const speech = jest.mocked(Speech);
const FAILED = failedCueOutput('speech');

const voice = (language: string): Speech.Voice => ({
  identifier: `voice-${language}`,
  name: language,
  quality: Speech.VoiceQuality.Default,
  language,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describeSpeechSynthesizerContract(
  'ExpoSpeechSynthesizer',
  () => new ExpoSpeechSynthesizer(CUE_VOICE_LANGUAGE),
);

describe('ExpoSpeechSynthesizer', () => {
  it('speaks in the cue language (en-US, Q12) after stopping the current utterance', async () => {
    const order: string[] = [];
    speech.stop.mockImplementation(() => {
      order.push('stop');
      return Promise.resolve();
    });
    speech.speak.mockImplementation((text) => {
      order.push(`speak ${text}`);
    });

    await new ExpoSpeechSynthesizer(CUE_VOICE_LANGUAGE).speak('Rest. Next: Squats');

    expect(CUE_VOICE_LANGUAGE).toBe('en-US');
    expect(order).toEqual(['stop', 'speak Rest. Next: Squats']);
    expect(speech.speak).toHaveBeenCalledWith('Rest. Next: Squats', { language: 'en-US' });
  });

  it.each([
    ['an exact voice', ['de-DE', 'en-US'], true],
    ['an underscore / lower-case variant', ['en_us'], true],
    ['no voice for the language', ['de-DE', 'en-GB'], false],
  ])('is available with %s', async (_case, languages, available) => {
    speech.getAvailableVoicesAsync.mockResolvedValueOnce(languages.map(voice));

    expect(await new ExpoSpeechSynthesizer(CUE_VOICE_LANGUAGE).isAvailable()).toEqual({
      ok: true,
      value: available,
    });
  });

  it('answers errors, never throws, when the speech engine fails', async () => {
    const synthesizer = new ExpoSpeechSynthesizer(CUE_VOICE_LANGUAGE);
    speech.getAvailableVoicesAsync.mockRejectedValueOnce(new Error('no engine'));
    expect(await synthesizer.isAvailable()).toEqual(FAILED);

    speech.speak.mockImplementationOnce(() => {
      throw new Error('no engine');
    });
    expect(await synthesizer.speak('Go')).toEqual(FAILED);

    speech.stop.mockRejectedValueOnce(new Error('no engine'));
    expect(await synthesizer.stop()).toEqual(FAILED);
  });
});
