import type { ReactElement } from 'react';
import { View } from 'react-native';

import { Button, useTheme } from '@shared/ui';

/** Which controls the snapshot allows (`allowedCommands`); the rules stay in the engine (S3-18). */
export interface EnabledControls {
  readonly pause: boolean;
  readonly resume: boolean;
  readonly skip: boolean;
  readonly back: boolean;
  readonly done: boolean;
}

export interface PlayerControlsProps {
  readonly enabled: EnabledControls;
  /** Shows the one Pause / Resume toggle in its Resume state. */
  readonly paused: boolean;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onSkip: () => void;
  readonly onBack: () => void;
  readonly onDone: () => void;
}

/**
 * The bottom-third control bar (S3-18): Done as the large main action, Back / Pause-Resume / Skip
 * below it. Controls the snapshot does not allow are disabled and announced as such, never hidden.
 * "End workout" is deliberately not here, so it cannot be hit by accident.
 */
export function PlayerControls({
  enabled,
  paused,
  onPause,
  onResume,
  onSkip,
  onBack,
  onDone,
}: PlayerControlsProps): ReactElement {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.medium }}>
      <Button label="Done" disabled={!enabled.done} onPress={onDone} />
      <View style={{ flexDirection: 'row', gap: spacing.small }}>
        <FlexItem>
          <Button label="Back" variant="secondary" disabled={!enabled.back} onPress={onBack} />
        </FlexItem>
        <FlexItem>
          {paused ? (
            <Button
              label="Resume"
              variant="secondary"
              disabled={!enabled.resume}
              onPress={onResume}
            />
          ) : (
            <Button label="Pause" variant="secondary" disabled={!enabled.pause} onPress={onPause} />
          )}
        </FlexItem>
        <FlexItem>
          <Button label="Skip" variant="secondary" disabled={!enabled.skip} onPress={onSkip} />
        </FlexItem>
      </View>
    </View>
  );
}

function FlexItem({ children }: { readonly children: ReactElement }): ReactElement {
  return <View style={{ flex: 1 }}>{children}</View>;
}
