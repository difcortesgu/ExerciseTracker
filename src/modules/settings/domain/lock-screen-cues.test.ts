import { effectiveLockScreenCues } from './lock-screen-cues';

describe('effectiveLockScreenCues (S4-13b, Q4)', () => {
  it('is off on a fresh install (nothing stored)', () => {
    expect(effectiveLockScreenCues(null, 'denied')).toEqual({
      on: false,
      stored: false,
      permission: 'denied',
    });
  });

  it('is on only when stored on and the permission is granted', () => {
    expect(effectiveLockScreenCues(true, 'granted')).toEqual({
      on: true,
      stored: true,
      permission: 'granted',
    });
  });

  it.each(['denied', 'blocked'] as const)(
    'reads as off but still stored on when the permission was revoked (%s)',
    (permission) => {
      expect(effectiveLockScreenCues(true, permission)).toEqual({
        on: false,
        stored: true,
        permission,
      });
    },
  );

  it('stays off when stored off, even with the permission granted', () => {
    expect(effectiveLockScreenCues(false, 'granted')).toMatchObject({ on: false, stored: false });
  });
});
