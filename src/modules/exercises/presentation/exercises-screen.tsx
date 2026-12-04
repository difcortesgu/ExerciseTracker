import { useRouter } from 'expo-router';
import { useCallback, type ReactElement } from 'react';
import { View } from 'react-native';

import { Button, Screen, TextField, useRefreshOnReturn, useTheme } from '@shared/ui';

import type { ExerciseListItem } from '../application/exercise-dtos';

import { exerciseRoutes } from './exercise-routes';
import { LibraryContent } from './library-content';
import { LibraryFilters } from './library-filters';
import { useExerciseLibrary } from './use-exercise-library';

export { MAX_MOUNTED_ROWS } from './library-content';

/**
 * Exercises tab: the exercise library (S1-16). Search while typing, combinable filters, the
 * virtualised list, and Add exercise in thumb reach. It stays mounted under the stack, so search,
 * filters and scroll position survive the detail and the form; the list refreshes on return.
 */
export function ExercisesScreen(): ReactElement {
  const library = useExerciseLibrary();
  const router = useRouter();
  const { spacing } = useTheme();
  useRefreshOnReturn(library.reload);

  const openExercise = useCallback(
    (item: ExerciseListItem) => router.push(exerciseRoutes.detail(item.id)),
    [router],
  );

  return (
    <Screen title="Exercises">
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
      <LibraryContent library={library} onOpen={openExercise} />
      <Button label="Add exercise" onPress={() => router.push(exerciseRoutes.create())} />
    </Screen>
  );
}
