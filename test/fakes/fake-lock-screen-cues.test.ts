import { unwrap } from '@test/support/unwrap';

import { FakeLockScreenCues } from './fake-lock-screen-cues';

describe('FakeLockScreenCues', () => {
  it('starts off', async () => {
    expect(unwrap(await new FakeLockScreenCues().getLockScreenCues()).on).toBe(false);
  });

  it('turns on when the dialog is granted', async () => {
    const fake = new FakeLockScreenCues();

    const state = unwrap(await fake.setLockScreenCues(true));

    expect(state).toEqual({ on: true, stored: true, permission: 'granted' });
    expect(unwrap(await fake.getLockScreenCues())).toEqual(state);
  });

  it.each(['denied', 'blocked'] as const)(
    'stays off when the dialog answers %s',
    async (answer) => {
      const fake = new FakeLockScreenCues();
      fake.answerDialogWith(answer);

      expect(unwrap(await fake.setLockScreenCues(true))).toEqual({
        on: false,
        stored: false,
        permission: answer,
      });
    },
  );

  it('turns off keeping the permission, and records the calls', async () => {
    const fake = new FakeLockScreenCues({ on: true, stored: true, permission: 'granted' });

    expect(unwrap(await fake.setLockScreenCues(false))).toEqual({
      on: false,
      stored: false,
      permission: 'granted',
    });
    expect(fake.requests).toEqual([false]);
  });
});
