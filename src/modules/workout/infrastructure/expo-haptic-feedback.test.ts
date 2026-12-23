import { describeHapticFeedbackContract } from '@test/contracts/workout/haptic-feedback.contract';
import { failedCueOutput } from '@test/fakes/cue-output-failure';
import * as Haptics from 'expo-haptics';

import { ExpoHapticFeedback } from './expo-haptic-feedback';

// Mocked native boundary: the vibration calls (the enums stay real).
jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof import('expo-haptics')>('expo-haptics'),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

const haptics = jest.mocked(Haptics);

beforeEach(() => {
  jest.clearAllMocks();
});

describeHapticFeedbackContract('ExpoHapticFeedback', () => new ExpoHapticFeedback());

describe('ExpoHapticFeedback', () => {
  it('plays light and medium as impacts and success as a notification (A6)', async () => {
    const feedback = new ExpoHapticFeedback();

    await feedback.play('light');
    await feedback.play('medium');
    await feedback.play('success');

    expect(haptics.impactAsync.mock.calls).toEqual([
      [Haptics.ImpactFeedbackStyle.Light],
      [Haptics.ImpactFeedbackStyle.Medium],
    ]);
    expect(haptics.notificationAsync.mock.calls).toEqual([
      [Haptics.NotificationFeedbackType.Success],
    ]);
  });

  it('answers an error, never throws, when vibration fails natively', async () => {
    haptics.impactAsync.mockRejectedValueOnce(new Error('no vibrator'));

    expect(await new ExpoHapticFeedback().play('light')).toEqual(failedCueOutput('haptics'));
  });
});
