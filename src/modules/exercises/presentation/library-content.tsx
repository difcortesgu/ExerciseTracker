import { useCallback, useState, type ReactElement } from 'react';
import { FlatList, View } from 'react-native';

import { BodyText, EmptyState, ErrorState, LoadingState } from '@shared/ui';

import type { ExerciseListItem } from '../application/exercise-dtos';

import { DownloadImagesLink } from './download-images-link';
import { exerciseErrorMessage } from './exercise-error-texts';
import { ExerciseRow } from './exercise-row';
import { CLEAR_FILTERS_LABEL } from './library-filters';
import { resultCountText } from './library-texts';
import type { ExerciseLibrary } from './use-exercise-library';

/** Rows rendered before the first scroll, and per batch while scrolling. */
const ROWS_PER_BATCH = 12;
/** Screens' worth of rows kept mounted around the visible ones (virtualisation window). */
const WINDOW_SCREENS = 5;
/**
 * Upper bound of rows mounted at once: the list is virtualised, so ~900 exercises never mount
 * ~900 rows (S1-16; asserted by the screen test).
 */
export const MAX_MOUNTED_ROWS = 60;

const LOADING_LABEL = 'Loading exercises';
const LOAD_FAILED_TITLE = 'Could not load exercises';
const NO_MATCH_MESSAGE = 'No exercises match';

const keyOf = (item: ExerciseListItem) => item.id;

export interface LibraryContentProps {
  readonly library: ExerciseLibrary;
  /** Tapping an exercise: open its detail (Exercises tab) or pick it (picker, S2-21). */
  readonly onOpen: (item: ExerciseListItem) => void;
  /** Link unavailable thumbnails to the offline images in Settings (S1-28); off in the picker. */
  readonly offerImageDownload?: boolean;
}

/**
 * Loading, error, empty or the virtualised list of the exercise library (S1-16, S1-13 seeding
 * states), shared by the Exercises tab and the exercise picker (S2-21).
 */
export function LibraryContent({
  library,
  onOpen,
  offerImageDownload = true,
}: LibraryContentProps): ReactElement {
  const { list } = library;
  const [hasUnavailableImage, setHasUnavailableImage] = useState(false);
  const reportUnavailable = useCallback(() => setHasUnavailableImage(true), []);
  switch (list.status) {
    case 'loading':
      return <LoadingState label={LOADING_LABEL} />;
    case 'failed':
      return (
        <ErrorState
          title={LOAD_FAILED_TITLE}
          message={exerciseErrorMessage(list.error)}
          onRetry={library.reload}
        />
      );
    case 'loaded':
      return list.value.length === 0 ? (
        <EmptyState
          message={NO_MATCH_MESSAGE}
          {...(library.hasActiveFilters
            ? { action: { label: CLEAR_FILTERS_LABEL, onPress: library.clearFilters } }
            : {})}
        />
      ) : (
        <View style={{ flex: 1 }}>
          <BodyText tone="textMuted">{resultCountText(list.value.length)}</BodyText>
          {hasUnavailableImage && offerImageDownload ? <DownloadImagesLink /> : null}
          <FlatList
            data={list.value}
            keyExtractor={keyOf}
            renderItem={({ item }) => (
              <ExerciseRow
                item={item}
                onOpen={onOpen}
                onBuiltInImageUnavailable={reportUnavailable}
              />
            )}
            initialNumToRender={ROWS_PER_BATCH}
            maxToRenderPerBatch={ROWS_PER_BATCH}
            windowSize={WINDOW_SCREENS}
            removeClippedSubviews
            keyboardShouldPersistTaps="handled"
          />
        </View>
      );
  }
}
