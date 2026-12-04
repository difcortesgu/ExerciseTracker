import type { ReactElement } from 'react';
import { Modal, View } from 'react-native';

import { Button, Screen, TextField, useTheme } from '@shared/ui';

import type { ExerciseListItem } from '../application/exercise-dtos';

import { LibraryContent } from './library-content';
import { LibraryFilters } from './library-filters';
import { useExerciseLibrary } from './use-exercise-library';

const TITLE = 'Choose an exercise';
const CANCEL_LABEL = 'Cancel';

export interface ExercisePickerProps {
  readonly visible: boolean;
  /** The tapped exercise; the caller closes the picker. */
  readonly onPick: (item: ExerciseListItem) => void;
  /** Cancel or Android's back button: nothing is picked. */
  readonly onCancel: () => void;
}

function PickerContent({ onPick, onCancel }: Omit<ExercisePickerProps, 'visible'>): ReactElement {
  const library = useExerciseLibrary();
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel="Exercise picker" style={{ flex: 1 }}>
      <Screen title={TITLE}>
        <View style={{ gap: spacing.small }}>
          <TextField
            label="Search exercises"
            hideLabel
            placeholder="Search exercises"
            value={library.text}
            onChangeText={library.setText}
          />
          <LibraryFilters library={library} />
        </View>
        <LibraryContent library={library} onOpen={onPick} offerImageDownload={false} />
        <Button label={CANCEL_LABEL} variant="secondary" onPress={onCancel} />
      </Screen>
    </View>
  );
}

/**
 * Reusable exercise picker (S2-21, ADR-005 §5), shown as a full-screen modal by other modules'
 * screens (the routine editor). It is the library itself — the same search, filters, order,
 * seeding/error states and "Custom" badges, through the library's view model and use cases — so no
 * matching rule exists anywhere else. Archived exercises never appear (the library lists active
 * ones only).
 */
export function ExercisePicker({ visible, onPick, onCancel }: ExercisePickerProps): ReactElement {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      {visible ? <PickerContent onPick={onPick} onCancel={onCancel} /> : null}
    </Modal>
  );
}
