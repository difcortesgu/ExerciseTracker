import { describeScreenKeepAwakeContract } from '@test/contracts/workout/screen-keep-awake.contract';

import { cueOutputFailure } from './cue-output-failure';
import { FakeScreenKeepAwake } from './fake-screen-keep-awake';

describeScreenKeepAwakeContract('FakeScreenKeepAwake', () => new FakeScreenKeepAwake());

describe('FakeScreenKeepAwake', () => {
  it('tells whether the screen is kept on', async () => {
    const keepAwake = new FakeScreenKeepAwake();
    expect(keepAwake.isActive).toBe(false);

    await keepAwake.activate();
    expect(keepAwake.isActive).toBe(true);

    await keepAwake.release();
    expect(keepAwake.isActive).toBe(false);
  });

  it('answers the arranged failure and keeps its state', async () => {
    const keepAwake = new FakeScreenKeepAwake().failOn('activate');

    expect(await keepAwake.activate()).toEqual({
      ok: false,
      error: cueOutputFailure('keepAwake'),
    });
    expect(keepAwake.isActive).toBe(false);
  });
});
