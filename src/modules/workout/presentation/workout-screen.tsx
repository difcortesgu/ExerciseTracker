import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import type { RoutineListItem } from '@modules/routines';
import {
  Button,
  countText,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  useTheme,
} from '@shared/ui';

import { estimateText } from './player-texts';
import { ResumePrompt } from './resume-prompt';
import {
  useStartableRoutines,
  type ReadyRoutineListItem,
  type StartableRoutines,
} from './use-startable-routines';
import { workoutRoutes } from './workout-routes';

const UNTITLED_ROUTINE = 'Untitled routine';
const LOAD_ERROR_MESSAGE = 'Your routines could not be read on this phone. Try again.';

const displayName = (item: RoutineListItem): string =>
  item.name.length === 0 ? UNTITLED_ROUTINE : item.name;

const durationOf = (item: ReadyRoutineListItem): string => estimateText(item.readiness.estimate);

const draftsText = (count: number): string =>
  `${countText(count, 'routine')} ${count === 1 ? 'needs' : 'need'} fixing in Routines`;

function RoutineRow({
  item,
  onChoose,
}: {
  readonly item: ReadyRoutineListItem;
  readonly onChoose: (item: RoutineListItem) => void;
}): ReactElement {
  const { colors, spacing, typography, interaction } = useTheme();
  const name = displayName(item);
  const duration = durationOf(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${duration}`}
      onPress={() => onChoose(item)}
      style={({ pressed }) => ({
        minHeight: interaction.minTouchTargetSize,
        justifyContent: 'center',
        paddingVertical: spacing.small,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        opacity: pressed ? interaction.pressedOpacity : 1,
      })}
    >
      <Text
        style={{
          color: colors.text,
          fontSize: typography.bodySize,
          fontWeight: typography.strongWeight,
        }}
      >
        {name}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.captionSize }}>{duration}</Text>
    </Pressable>
  );
}

interface ListContentProps {
  readonly routines: StartableRoutines;
  readonly onChoose: (item: RoutineListItem) => void;
  readonly onOpenRoutines: () => void;
}

function ListContent({ routines, onChoose, onOpenRoutines }: ListContentProps): ReactElement {
  const { spacing } = useTheme();
  return (
    <View style={{ flex: 1, gap: spacing.medium }}>
      {routines.ready.length === 0 ? (
        <EmptyState
          message="No ready routines yet"
          action={{ label: 'Go to Routines', onPress: onOpenRoutines }}
        />
      ) : (
        <FlatList
          data={routines.ready}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <RoutineRow item={item} onChoose={onChoose} />}
        />
      )}
      {routines.draftCount > 0 && routines.ready.length > 0 ? (
        <Button
          label={draftsText(routines.draftCount)}
          variant="secondary"
          onPress={onOpenRoutines}
        />
      ) : null}
    </View>
  );
}

/**
 * Workout tab (S3-16, S4-18, S4-19): a Quick workout button, the "Resume workout?" prompt for a
 * workout killed with the app, and the Ready routines to start, from `ListRoutines` (no own readiness rule),
 * with a pointer to the Routines tab for drafts. Choosing one asks to confirm before the player
 * opens. The list refreshes when the tab is shown again.
 */
export function WorkoutScreen(): ReactElement {
  const { state, reload } = useStartableRoutines();
  const router = useRouter();
  const [choice, setChoice] = useState<RoutineListItem | null>(null);
  const openRoutines = () => router.push(workoutRoutes.routines());
  const start = (item: RoutineListItem) => {
    setChoice(null);
    router.push(workoutRoutes.player(item.id));
  };

  return (
    <Screen title="Workout">
      <Button
        label="Quick workout"
        variant="secondary"
        onPress={() => router.push(workoutRoutes.quick())}
      />
      {state.status === 'loading' ? <LoadingState label="Loading routines" /> : null}
      {state.status === 'failed' ? (
        <ErrorState title="Could not load routines" message={LOAD_ERROR_MESSAGE} onRetry={reload} />
      ) : null}
      {state.status === 'loaded' ? (
        <ListContent routines={state.value} onChoose={setChoice} onOpenRoutines={openRoutines} />
      ) : null}
      <ResumePrompt />
      <Dialog
        visible={choice !== null}
        title={choice === null ? '' : `Start '${displayName(choice)}'?`}
        actions={
          choice === null
            ? []
            : [
                { label: 'Start', onPress: () => start(choice) },
                { label: 'Cancel', variant: 'secondary', onPress: () => setChoice(null) },
              ]
        }
        onDismiss={() => setChoice(null)}
      />
    </Screen>
  );
}
