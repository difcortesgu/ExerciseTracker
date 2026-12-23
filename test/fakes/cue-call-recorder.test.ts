import { flushPromises } from '@test/support/flush-promises';

import { CueCallRecorder } from './cue-call-recorder';
import { cueOutputFailure } from './cue-output-failure';

type Method = 'prepare' | 'release';

const aRecorder = () => new CueCallRecorder<Method>('audio');

describe('CueCallRecorder', () => {
  it('records each call in order and answers ok, or the arranged failure', async () => {
    const recorder = aRecorder();
    recorder.failOn('release');

    expect(await recorder.answer('prepare', 'ready')).toEqual({ ok: true, value: 'ready' });
    expect(await recorder.answer('release', undefined)).toEqual({
      ok: false,
      error: cueOutputFailure('audio'),
    });
    expect(recorder.calls).toEqual(['prepare', 'release']);
  });

  describe('hold', () => {
    it('lets the next call of a method land (recorded and answered) only once resumed', async () => {
      const recorder = aRecorder();
      const resume = recorder.hold('release');
      const settled = jest.fn();

      void recorder.answer('release', undefined).then(settled);
      await recorder.answer('prepare', undefined);
      await flushPromises();

      expect(recorder.calls).toEqual(['prepare']);
      expect(settled).not.toHaveBeenCalled();

      resume();
      await flushPromises();

      expect(recorder.calls).toEqual(['prepare', 'release']);
      expect(settled).toHaveBeenCalledWith({ ok: true, value: undefined });
    });

    it('holds only the next call of that method', async () => {
      const recorder = aRecorder();
      recorder.hold('release');

      void recorder.answer('release', undefined);
      await recorder.answer('release', undefined);

      expect(recorder.calls).toEqual(['release']);
    });

    it('lets a call through at once when it was resumed before it came', async () => {
      const recorder = aRecorder();
      recorder.hold('prepare')();

      await recorder.answer('prepare', undefined);

      expect(recorder.calls).toEqual(['prepare']);
    });
  });
});
