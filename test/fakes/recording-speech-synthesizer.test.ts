import { describeSpeechSynthesizerContract } from '@test/contracts/workout/speech-synthesizer.contract';

import { cueOutputFailure } from './cue-output-failure';
import { RecordingSpeechSynthesizer } from './recording-speech-synthesizer';

describeSpeechSynthesizerContract(
  'RecordingSpeechSynthesizer',
  () => new RecordingSpeechSynthesizer(),
);

describe('RecordingSpeechSynthesizer', () => {
  it('has a voice unless told otherwise', async () => {
    expect(await new RecordingSpeechSynthesizer().isAvailable()).toEqual({ ok: true, value: true });
    expect(await new RecordingSpeechSynthesizer({ available: false }).isAvailable()).toEqual({
      ok: true,
      value: false,
    });
  });

  it('records every call in order and the texts spoken', async () => {
    const speech = new RecordingSpeechSynthesizer();

    await speech.isAvailable();
    await speech.speak('Get ready. First: Pushups');
    await speech.stop();

    expect(speech.calls).toEqual(['isAvailable', 'speak', 'stop']);
    expect(speech.spoken).toEqual(['Get ready. First: Pushups']);
  });

  it('answers the arranged failure for one method', async () => {
    const speech = new RecordingSpeechSynthesizer().failOn('speak');

    expect(await speech.speak('Go')).toEqual({ ok: false, error: cueOutputFailure('speech') });
    expect(speech.spoken).toEqual(['Go']);
    expect(await speech.stop()).toEqual({ ok: true, value: undefined });
  });
});
