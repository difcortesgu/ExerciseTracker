import { Stack } from 'expo-router';
import type { ReactElement } from 'react';

import { useTheme } from '@shared/ui';

/** The tab navigator's route group (`app/(tabs)/`): the first screen, without a stack header. */
const TABS_ROUTE = '(tabs)';

/** The workout player route (`app/workout/[routineId].tsx`). */
const PLAYER_ROUTE = 'workout/[routineId]';

/** The quick workout and the resumed workout (S4-18, S4-19): full screen like the player. */
const QUICK_ROUTE = 'workout/quick';
const RESUME_ROUTE = 'workout/resume';

/** A saved session (S4-17): a stack screen with a header and back action. */
const SESSION_ROUTE = 'history/[sessionId]';

/**
 * Root navigator for `app/_layout.tsx` (ADR-001 §13): the tabs are the first screen, and screens
 * that open on top of them (exercise detail, create and edit forms) are pushed onto this stack
 * with a themed header and back action. The tabs stay mounted underneath, so their state (search
 * text, filters, scroll position) survives a round trip through a stack screen.
 */
export function AppStack(): ReactElement {
  const { colors, typography } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: typography.strongWeight },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name={TABS_ROUTE} options={{ headerShown: false }} />
      {/* Workout player (A1): full screen above the tabs, no header; the swipe-back gesture is off
          so a stray swipe cannot leave a running workout (Android back asks first, S3-02). */}
      <Stack.Screen name={PLAYER_ROUTE} options={{ headerShown: false, gestureEnabled: false }} />
      {/* A workout in progress is left through its own "End workout?" guard, like the player. */}
      <Stack.Screen name={QUICK_ROUTE} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name={RESUME_ROUTE} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name={SESSION_ROUTE} options={{ title: 'Workout' }} />
    </Stack>
  );
}
