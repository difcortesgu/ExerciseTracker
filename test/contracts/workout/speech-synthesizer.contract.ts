import type { SpeechSynthesizer } from '@modules/workout/application/ports/speech-synthesizer';

import { defineContract } from '../contract-harness';

/** Contract every `SpeechSynthesizer` honours (S3-12, S3-13): never throws. */
export const describeSpeechSynthesizerContract = defineContract<SpeechSynthesizer>(
  'SpeechSynthesizer',
  (speech) => {
    it('answers whether a voice for the cue language is installed', async () => {
      const available = await speech().isAvailable();

      expect(available.ok && typeof available.value).toBe('boolean');
    });

    it('speaks, also over an utterance still playing', async () => {
      expect(await speech().speak('Pushups, 40 seconds')).toEqual({ ok: true, value: undefined });
      expect(await speech().speak('Rest')).toEqual({ ok: true, value: undefined });
    });

    it('stops, harmlessly also when silent', async () => {
      expect(await speech().stop()).toEqual({ ok: true, value: undefined });
      await speech().speak('Go');
      expect(await speech().stop()).toEqual({ ok: true, value: undefined });
    });
  },
);
