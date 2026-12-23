import { describeAudioCuePlayerContract } from '@test/contracts/workout/audio-cue-player.contract';

import { flushPromises } from '@test/support/flush-promises';

import { cueOutputFailure } from './cue-output-failure';
import { RecordingAudioCuePlayer } from './recording-audio-cue-player';

describeAudioCuePlayerContract('RecordingAudioCuePlayer', () => new RecordingAudioCuePlayer());

describe('RecordingAudioCuePlayer', () => {
  it('records every call in order and the sounds played', async () => {
    const player = new RecordingAudioCuePlayer();

    await player.prepare();
    await player.play('longBeep');
    await player.play('shortBeep');
    await player.release();

    expect(player.calls).toEqual(['prepare', 'play', 'play', 'release']);
    expect(player.played).toEqual(['longBeep', 'shortBeep']);
  });

  it('answers the arranged failure for one method, still recording the call', async () => {
    const player = new RecordingAudioCuePlayer().failOn('prepare');

    expect(await player.prepare()).toEqual({ ok: false, error: cueOutputFailure('audio') });
    expect(await player.play('shortBeep')).toEqual({ ok: true, value: undefined });
    expect(player.calls).toEqual(['prepare', 'play']);
  });

  it('holds the next call of a method until resumed', async () => {
    const player = new RecordingAudioCuePlayer();
    const resume = player.hold('release');

    const released = player.release();
    await flushPromises();
    expect(player.calls).toEqual([]);

    resume();
    expect(await released).toEqual({ ok: true, value: undefined });
    expect(player.calls).toEqual(['release']);
  });
});
