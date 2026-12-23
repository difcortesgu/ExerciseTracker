import { CUE_SOUND_ASSETS } from './cue-sound-assets';

describe('CUE_SOUND_ASSETS', () => {
  it('bundles one WAV asset per cue sound (Metro asset ids; 1 under Jest)', () => {
    expect(CUE_SOUND_ASSETS).toEqual({ shortBeep: 1, longBeep: 1 });
  });
});
