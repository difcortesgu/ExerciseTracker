import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactElement, ReactNode } from 'react';
import { Text } from 'react-native';

import { createContainer, type Container } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { ok } from '@shared/domain/result';
import { InstalledAppInfoToken } from '@shared/application/installed-app-info';
import type { InstalledApp } from '@shared/domain/installed-app';
import { aReleaseInstall } from '@test/builders/installed-app.builder';
import {
  SetLockScreenCuesToken,
  type SetLockScreenCues,
} from '@modules/settings/application/set-lock-screen-cues';
import { FakeLockScreenCues } from '@test/fakes/fake-lock-screen-cues';
import { FakeInstalledAppInfo } from '@test/fakes/fake-installed-app-info';
import { FakeOfflineImages } from '@test/fakes/fake-offline-images';

import {
  ExerciseDataCreditsToken,
  OfflineImagesToken,
  type ExerciseDataCredits,
} from '@modules/exercises';
import {
  GetLockScreenCuesToken,
  GetUnitPreferencesToken,
  SetUnitPreferencesToken,
  SettingsScreen,
  type GetLockScreenCues,
  type GetUnitPreferences,
  type SetUnitPreferences,
  type UnitPreferences,
} from '@modules/settings';

/**
 * Test harness of the Settings tab (S05-11, S1-24, S1-28, S2-14): every dependency the screen
 * resolves, stubbed, and the screen rendered inside the app's navigation (the Units section re-reads
 * the preference when a screen gains focus).
 */

/** As registered from the seed manifest (S1-24); the screen must show exactly these values. */
export const credits: ExerciseDataCredits = Object.freeze({
  datasetName: 'free-exercise-db',
  repositoryUrl: 'https://github.com/yuhonas/free-exercise-db',
  licenceName: 'The Unlicense (public domain)',
  licenceUrl: 'https://unlicense.org/',
});

export interface SettingsDependencies {
  readonly installedApp: InstalledApp;
  readonly dataCredits: ExerciseDataCredits;
  readonly getUnitPreferences: GetUnitPreferences;
  readonly setUnitPreferences: SetUnitPreferences;
  /** The Lock-screen cues use cases (S4-13b); default: a fresh install (off). */
  readonly lockScreenCues: {
    readonly getLockScreenCues: GetLockScreenCues;
    readonly setLockScreenCues: SetLockScreenCues;
  };
}

/** A unit preference store in memory: saves are read back by the next Get. */
export function storedUnits(initial: UnitPreferences) {
  let current = initial;
  const saved: UnitPreferences[] = [];
  const getUnitPreferences: GetUnitPreferences = () => Promise.resolve(ok(current));
  const setUnitPreferences: SetUnitPreferences = (preferences) => {
    current = preferences;
    saved.push(preferences);
    return Promise.resolve(ok(undefined));
  };
  return { getUnitPreferences, setUnitPreferences, saved };
}

function offlineImages(): FakeOfflineImages {
  const service = new FakeOfflineImages();
  service.givenImages({ cached: 1746, missing: 0, sizeBytes: 1 });
  return service;
}

export function settingsContainer(overrides: Partial<SettingsDependencies> = {}): Container {
  const units = storedUnits({ weight: 'kg', distance: 'metric' });
  const dependencies: SettingsDependencies = {
    installedApp: aReleaseInstall().build(),
    dataCredits: credits,
    getUnitPreferences: units.getUnitPreferences,
    setUnitPreferences: units.setUnitPreferences,
    lockScreenCues: new FakeLockScreenCues(),
    ...overrides,
  };
  return createContainer()
    .register(InstalledAppInfoToken, () => new FakeInstalledAppInfo(dependencies.installedApp))
    .register(OfflineImagesToken, offlineImages)
    .register(ExerciseDataCreditsToken, () => dependencies.dataCredits)
    .register(GetUnitPreferencesToken, () => dependencies.getUnitPreferences)
    .register(SetUnitPreferencesToken, () => dependencies.setUnitPreferences)
    .register(GetLockScreenCuesToken, () => dependencies.lockScreenCues.getLockScreenCues)
    .register(SetLockScreenCuesToken, () => dependencies.lockScreenCues.setLockScreenCues);
}

function withContainer(container: Container) {
  return function SettingsWrapper({ children }: { readonly children: ReactNode }): ReactElement {
    return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
  };
}

/** Renders the Settings tab in a navigator, with a second tab to leave and come back. */
export async function renderSettings(container: Container = settingsContainer()) {
  return renderRouter(
    {
      _layout: () => <Slot />,
      settings: SettingsScreen,
      elsewhere: () => <Text>Elsewhere</Text>,
    },
    { initialUrl: '/settings', wrapper: withContainer(container) },
  );
}
