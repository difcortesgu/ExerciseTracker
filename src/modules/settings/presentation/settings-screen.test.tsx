import { screen } from 'expo-router/testing-library';

import { aDevelopmentInstall, aReleaseInstall } from '@test/builders/installed-app.builder';
import { credits, renderSettings, settingsContainer } from '@test/support/settings-screen-harness';

describe('SettingsScreen', () => {
  it('shows the Settings title', async () => {
    await renderSettings();

    expect(screen.getByLabelText('Settings screen')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
  });

  it('says which settings are still to come (sounds and theme)', async () => {
    await renderSettings();

    expect(screen.getByLabelText('Empty state')).toHaveTextContent(/sounds and theme/i);
    expect(screen.getByLabelText('Empty state')).not.toHaveTextContent(/units/i);
  });

  describe('installed build (S05-11)', () => {
    it('shows the version and build number of a release build', async () => {
      await renderSettings(
        settingsContainer({
          installedApp: aReleaseInstall().withVersion('0.1.0').withBuildNumber(42).build(),
        }),
      );

      expect(screen.getByLabelText('App version')).toHaveTextContent('Version 0.1.0 (build 42)');
    });

    it('says it is a development build in Expo Go or a development build', async () => {
      await renderSettings(
        settingsContainer({ installedApp: aDevelopmentInstall().withVersion('0.1.0').build() }),
      );

      expect(screen.getByLabelText('App version')).toHaveTextContent(
        'Version 0.1.0 (development build)',
      );
    });
  });

  describe('offline images (S1-28)', () => {
    it('shows the "Offline images" section of the exercise library', async () => {
      await renderSettings();

      expect(screen.getByRole('header', { name: 'Offline images' })).toBeOnTheScreen();
      expect(screen.getByText('All images are available offline')).toBeOnTheScreen();
    });
  });

  describe('credits (S1-24)', () => {
    it('credits the exercise data and images with their source and licence', async () => {
      await renderSettings();

      expect(screen.getByRole('header', { name: 'Credits' })).toBeOnTheScreen();
      const creditsSection = screen.getByLabelText('Exercise data credits');
      expect(creditsSection).toHaveTextContent(/Exercise data and images: free-exercise-db/);
      expect(creditsSection).toHaveTextContent(/https:\/\/github\.com\/yuhonas\/free-exercise-db/);
      expect(creditsSection).toHaveTextContent(/Licence: The Unlicense \(public domain\)/);
      expect(creditsSection).toHaveTextContent(/https:\/\/unlicense\.org\//);
    });

    it('shows whatever credits are registered, so they exist only next to the seed', async () => {
      const otherPin = { ...credits, datasetName: 'free-exercise-db (fork)', licenceName: 'MIT' };

      await renderSettings(settingsContainer({ dataCredits: otherPin }));

      const creditsSection = screen.getByLabelText('Exercise data credits');
      expect(creditsSection).toHaveTextContent(
        /Exercise data and images: free-exercise-db \(fork\)/,
      );
      expect(creditsSection).toHaveTextContent(/Licence: MIT/);
    });
  });
});
