import { describeHapticFeedbackContract } from '@test/contracts/workout/haptic-feedback.contract';

import { cueOutputFailure } from './cue-output-failure';
import { RecordingHapticFeedback } from './recording-haptic-feedback';

describeHapticFeedbackContract('RecordingHapticFeedback', () => new RecordingHapticFeedback());

describe('RecordingHapticFeedback', () => {
  it('records the patterns played, in order', async () => {
    const haptics = new RecordingHapticFeedback();

    await haptics.play('medium');
    await haptics.play('success');

    expect(haptics.played).toEqual(['medium', 'success']);
  });

  it('answers the arranged failure', async () => {
    const haptics = new RecordingHapticFeedback().failOn('play');

    expect(await haptics.play('light')).toEqual({ ok: false, error: cueOutputFailure('haptics') });
  });
});
