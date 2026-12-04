import { GetUnitPreferencesToken } from './get-unit-preferences';
import { SetUnitPreferencesToken } from './set-unit-preferences';
import { UnitPreferencesStoreToken } from './unit-preferences-store';

const TOKENS = [
  // Port (implemented by an infrastructure adapter, wired in src/core/di)
  [UnitPreferencesStoreToken, 'settings.UnitPreferencesStore'],
  // Use cases (GetUnitPreferences is read by other modules through @modules/settings)
  [GetUnitPreferencesToken, 'settings.GetUnitPreferences'],
  [SetUnitPreferencesToken, 'settings.SetUnitPreferences'],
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
