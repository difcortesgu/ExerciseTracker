import { describeScreenKeepAwakeContract } from '@test/contracts/workout/screen-keep-awake.contract';
import { failedCueOutput } from '@test/fakes/cue-output-failure';
import * as KeepAwake from 'expo-keep-awake';

import { ExpoScreenKeepAwake, WORKOUT_KEEP_AWAKE_TAG } from './expo-screen-keep-awake';

// Mocked native boundary: the screen-on flag.
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));

const keepAwake = jest.mocked(KeepAwake);
const FAILED = failedCueOutput('keepAwake');

beforeEach(() => {
  jest.clearAllMocks();
});

describeScreenKeepAwakeContract('ExpoScreenKeepAwake', () => new ExpoScreenKeepAwake());

describe('ExpoScreenKeepAwake', () => {
  it('activates and releases with one named tag; releasing twice deactivates once', async () => {
    const screen = new ExpoScreenKeepAwake();

    await screen.activate();
    await screen.release();
    await screen.release();

    expect(WORKOUT_KEEP_AWAKE_TAG).toBe('workout-player');
    expect(keepAwake.activateKeepAwakeAsync.mock.calls).toEqual([[WORKOUT_KEEP_AWAKE_TAG]]);
    expect(keepAwake.deactivateKeepAwake.mock.calls).toEqual([[WORKOUT_KEEP_AWAKE_TAG]]);
  });

  it('answers errors, never throws, when the native calls fail', async () => {
    const screen = new ExpoScreenKeepAwake();
    keepAwake.activateKeepAwakeAsync.mockRejectedValueOnce(new Error('no window'));
    expect(await screen.activate()).toEqual(FAILED);

    await screen.activate();
    keepAwake.deactivateKeepAwake.mockRejectedValueOnce(new Error('no window'));
    expect(await screen.release()).toEqual(FAILED);
  });
});
