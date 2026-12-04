import type { ReactElement, ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { Resolver } from '@core/di/container';

import { AppBootstrapGate } from './app-bootstrap-gate';
import { DependencyProvider } from './dependency-provider';

export interface AppShellProps {
  /** The composition-root container (tests pass one registered with fakes). */
  readonly resolver: Resolver;
  /** The routes (the root navigator, `AppStack`). */
  readonly children: ReactNode;
  /**
   * Rendered next to the routes, and like them **only after a successful startup**: never over the
   * startup failure screen and never delaying startup (e.g. the update prompt, S05-08 / Q6).
   */
  readonly overlay?: ReactNode;
}

/** The gesture root fills the window, so every screen can host drag handles. */
const GESTURE_ROOT_STYLE = { flex: 1 } as const;

/**
 * Root layout composition (QA-05-3): DI binding, status bar and startup gate in one tested place,
 * so `app/_layout.tsx` only passes the routes and the feature overlays. Feature modules are passed
 * in as `overlay`, which keeps `src/core/presentation` independent of them (ADR-003 §6).
 * Everything sits in Gesture Handler's root view, which the routine editor's drag-and-drop list
 * needs (ADR-005 §10).
 */
export function AppShell({ resolver, children, overlay }: AppShellProps): ReactElement {
  return (
    <GestureHandlerRootView testID="gesture-root" style={GESTURE_ROOT_STYLE}>
      <DependencyProvider resolver={resolver}>
        <StatusBar style="auto" />
        <AppBootstrapGate>
          {children}
          {overlay}
        </AppBootstrapGate>
      </DependencyProvider>
    </GestureHandlerRootView>
  );
}
