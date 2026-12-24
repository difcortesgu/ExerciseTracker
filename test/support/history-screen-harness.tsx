import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactElement, ReactNode } from 'react';
import { Text } from 'react-native';

import { createContainer, type Container } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { DeleteSessionToken } from '@modules/history/application/delete-session';
import { DeleteSetLogToken } from '@modules/history/application/delete-set-log';
import { GetSessionToken } from '@modules/history/application/get-session';
import { ListSessionsToken } from '@modules/history/application/list-sessions';
import { UpdateSetLogToken } from '@modules/history/application/update-set-log';
import { GetUnitPreferencesToken, type UnitPreferences } from '@modules/settings';
import { ok } from '@shared/domain/result';

import type { FakeHistoryUseCases } from '@test/fakes/fake-history-use-cases';

/**
 * Harness of the History screens (S4-16, S4-17): the fake use cases and the unit preference
 * registered in a container, and routes for the tab, the detail and a stand-in "Workout" tab.
 */

export function historyContainer(
  history: FakeHistoryUseCases,
  units: UnitPreferences = { weight: 'kg', distance: 'metric' },
): Container {
  return createContainer()
    .register(ListSessionsToken, () => history.listSessions)
    .register(GetSessionToken, () => history.getSession)
    .register(UpdateSetLogToken, () => history.updateSetLog)
    .register(DeleteSetLogToken, () => history.deleteSetLog)
    .register(DeleteSessionToken, () => history.deleteSession)
    .register(GetUnitPreferencesToken, () => () => Promise.resolve(ok(units)));
}

export function withHistoryContainer(container: Container) {
  return function HistoryWrapper({ children }: { readonly children: ReactNode }): ReactElement {
    return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
  };
}

export async function renderHistoryRoutes(
  routes: Record<string, () => ReactElement | null>,
  container: Container,
  initialUrl: string,
) {
  return renderRouter(
    {
      _layout: () => <Stack screenOptions={{ headerShown: false }} />,
      index: () => <Text>Workout tab</Text>,
      ...routes,
    },
    { initialUrl, wrapper: withHistoryContainer(container) },
  );
}
