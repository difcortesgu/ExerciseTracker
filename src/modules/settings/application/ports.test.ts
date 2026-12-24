import { GetLockScreenCuesToken } from './get-lock-screen-cues';
import { GetUnitPreferencesToken } from './get-unit-preferences';
import { LockScreenCuesStoreToken } from './lock-screen-cues-store';
import { SetLockScreenCuesToken } from './set-lock-screen-cues';
import { SetUnitPreferencesToken } from './set-unit-preferences';
import { UnitPreferencesStoreToken } from './unit-preferences-store';

const TOKENS = [
  // Port (implemented by an infrastructure adapter, wired in src/core/di)
  [UnitPreferencesStoreToken, 'settings.UnitPreferencesStore'],
  [LockScreenCuesStoreToken, 'settings.LockScreenCuesStore'],
  // Use cases (GetUnitPreferences is read by other modules through @modules/settings)
  [GetUnitPreferencesToken, 'settings.GetUnitPreferences'],
  [SetUnitPreferencesToken, 'settings.SetUnitPreferences'],
  // Lock-screen cues (S4-13b; GetLockScreenCues is read by workout through @modules/settings)
  [GetLockScreenCuesToken, 'settings.GetLockScreenCues'],
  [SetLockScreenCuesToken, 'settings.SetLockScreenCues'],
] as const;

describe('settings port and use-case tokens', () => {
  it.each(TOKENS)('names its token after the port or use case (%#)', (token, description) => {
    expect(token.description).toBe(description);
  });

  it('gives every port and use case its own token', () => {
    const keys = TOKENS.map(([token]) => token.key);

    expect(new Set(keys).size).toBe(keys.length);
  });
});
