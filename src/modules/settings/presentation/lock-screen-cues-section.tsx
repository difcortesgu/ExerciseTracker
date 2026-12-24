import type { ReactElement } from 'react';
import { View } from 'react-native';

import {
  BodyText,
  ErrorState,
  LoadingState,
  SegmentedControl,
  Subheading,
  useTheme,
  type SegmentedOption,
} from '@shared/ui';

import { useLockScreenCues } from './use-lock-screen-cues';

type CuesChoice = 'on' | 'off';

const OPTIONS: readonly SegmentedOption<CuesChoice>[] = [
  { value: 'on', label: 'On', accessibilityLabel: 'Cues on' },
  { value: 'off', label: 'Off', accessibilityLabel: 'Cues off' },
];

/** Shown before the system dialog can appear: the reason for the permission, in one line. */
const EXPLANATION =
  'Sound and vibration at each phase change while your phone is locked. Android asks to allow notifications when you turn this on.';
const ANDROID_SETTINGS_HINT =
  'Android did not allow notifications. Turn them on for this app in Android settings, then try again.';
const LOAD_FAILED_MESSAGE = 'This setting could not be read on this phone. Try again.';
const SAVE_FAILED_MESSAGE = 'Could not save this setting. Try again.';

/**
 * Settings → Lock-screen cues (S4-13b, Q4): off by default. Turning it on explains why, then
 * Android asks for the notification permission; if it is denied or blocked the choice stays off
 * and the section says how to allow notifications in Android settings.
 */
export function LockScreenCuesSection(): ReactElement {
  const cues = useLockScreenCues();
  const { spacing } = useTheme();
  const { state } = cues;

  return (
    <View style={{ gap: spacing.small }}>
      <Subheading>Lock-screen cues</Subheading>
      <BodyText tone="textMuted">{EXPLANATION}</BodyText>
      {state.status === 'loading' ? <LoadingState label="Loading lock-screen cues" /> : null}
      {state.status === 'failed' ? (
        <ErrorState
          title="Could not load lock-screen cues"
          message={LOAD_FAILED_MESSAGE}
          onRetry={cues.reload}
        />
      ) : null}
      {state.status === 'loaded' ? (
        <SegmentedControl<CuesChoice>
          label="Lock-screen cues"
          options={OPTIONS}
          value={state.value.on ? 'on' : 'off'}
          onChange={(choice) => cues.setOn(choice === 'on')}
        />
      ) : null}
      {cues.showAndroidSettingsHint ? <BodyText>{ANDROID_SETTINGS_HINT}</BodyText> : null}
      {cues.saveFailed ? <BodyText>{SAVE_FAILED_MESSAGE}</BodyText> : null}
    </View>
  );
}
