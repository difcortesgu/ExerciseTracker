import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { ScrollView, View } from 'react-native';

import { ExercisePicker } from '@modules/exercises';
import {
  BodyText,
  Button,
  countText,
  Dialog,
  formatClock,
  Heading,
  Screen,
  useLeaveConfirmation,
  useTheme,
} from '@shared/ui';
import { toSeconds } from '@shared/domain/duration';

import type {
  QuickExerciseEntry,
  QuickWorkoutSession,
} from '../application/quick/quick-workout-session';

import { setDetail, summarySave, summaryTotals } from './player-texts';
import { QuickExerciseCard } from './quick-exercise-card';
import { QuickSetSheet } from './quick-set-sheet';
import { useBackToWorkoutTab } from './use-back-to-workout-tab';
import { useQuickWorkoutPlayer, type QuickWorkoutPlayer } from './use-quick-workout-player';
import { workoutRoutes } from './workout-routes';
import { WorkoutSummaryView, type SummarySet } from './workout-summary-view';

export const QUICK_WORKOUT_TITLE = 'Quick workout';
const EMPTY_HINT = 'Add an exercise to start logging sets.';

const endMessage = (sets: number): string =>
  `Your ${countText(sets, 'logged set')} ${sets === 1 ? 'is' : 'are'} saved as an ended workout.`;

function summarySets(entries: readonly QuickExerciseEntry[], player: QuickWorkoutPlayer) {
  return entries.flatMap(({ exercise, sets }): readonly SummarySet[] =>
    sets.map((log) => ({
      key: String(log.origin.stepIndex),
      title: `${exercise.name}, set ${log.origin.setNumber}`,
      detail: setDetail({ log }, player.units),
      skipped: log.status === 'skipped',
    })),
  );
}

function SheetHost({ player }: { readonly player: QuickWorkoutPlayer }): ReactElement | null {
  const { sheet, sheetEntry } = player;
  if (sheet === null || sheetEntry === null) return null;
  const logged =
    sheet.kind === 'edit'
      ? sheetEntry.sets.find((log) => log.origin.stepIndex === sheet.stepIndex)
      : undefined;
  const values = logged?.status === 'completed' ? logged.values : sheetEntry.nextValues;
  const setNumber = logged?.origin.setNumber ?? sheetEntry.sets.length + 1;
  return (
    <QuickSetSheet
      key={`${sheet.exerciseId}-${sheet.kind === 'edit' ? sheet.stepIndex : 'new'}`}
      entry={sheetEntry}
      subtitle={`Set ${setNumber}`}
      values={values}
      units={player.units}
      onSave={player.saveSheet}
      onClose={player.closeSheet}
    />
  );
}

/** The running quick workout: elapsed time, the exercises with their sets, Add exercise, Finish. */
function RunningQuick({
  player,
  onEnd,
}: {
  readonly player: QuickWorkoutPlayer;
  readonly onEnd: () => void;
}): ReactElement {
  const { spacing } = useTheme();
  const [picking, setPicking] = useState(false);
  const { snapshot } = player;
  const elapsed = formatClock(toSeconds(snapshot.elapsed));
  return (
    <>
      <Heading>{QUICK_WORKOUT_TITLE}</Heading>
      <View accessible accessibilityLabel={`Elapsed ${elapsed}`}>
        <BodyText>{`Elapsed ${elapsed}`}</BodyText>
      </View>
      <ScrollView contentContainerStyle={{ gap: spacing.medium }}>
        {snapshot.exercises.length === 0 ? (
          <BodyText tone="textMuted">{EMPTY_HINT}</BodyText>
        ) : null}
        {snapshot.exercises.map((entry) => (
          <QuickExerciseCard
            key={entry.exercise.id}
            entry={entry}
            units={player.units}
            onAddSet={() => player.openNewSet(entry.exercise.id)}
            onEditSet={(stepIndex) => player.openEdit(entry.exercise.id, stepIndex)}
          />
        ))}
        {player.addFailure === null ? null : <BodyText>{player.addFailure}</BodyText>}
        <Button label="Add exercise" variant="secondary" onPress={() => setPicking(true)} />
      </ScrollView>
      <SheetHost player={player} />
      <Button
        label="Finish workout"
        disabled={player.loggedSetCount === 0}
        onPress={player.finish}
      />
      <Button label="End workout" variant="secondary" onPress={onEnd} />
      <ExercisePicker
        visible={picking}
        onPick={(item) => {
          setPicking(false);
          void player.addExercise(item);
        }}
        onCancel={() => setPicking(false)}
      />
    </>
  );
}

/**
 * A quick workout in progress or finished (S4-18, S4-19): log sets freely for exercises added from
 * the library, see the elapsed time, **Finish** (completed) or confirmed **End** (saved as ended
 * early, Q1). Once finished it shows the summary and the save state like the timed player.
 */
export function QuickWorkoutPlayer({
  session,
}: {
  readonly session: QuickWorkoutSession;
}): ReactElement {
  const player = useQuickWorkoutPlayer(session);
  const leaveToTab = useBackToWorkoutTab();
  const router = useRouter();
  const { snapshot } = player;
  const guard = useLeaveConfirmation({
    shouldConfirm: snapshot.phase === 'running',
    title: 'End workout?',
    message: endMessage(player.loggedSetCount),
    confirmLabel: 'End',
    stayLabel: 'Keep going',
    onConfirm: player.endWorkout,
    // "End" shows the summary on this screen instead of leaving it.
    leaveAfterConfirm: false,
  });
  const { record, save } = snapshot;

  return (
    <Screen>
      {record === null ? (
        <RunningQuick player={player} onEnd={guard.ask} />
      ) : (
        <WorkoutSummaryView
          routineName={QUICK_WORKOUT_TITLE}
          outcome={record.endReason === 'completed' ? 'Completed' : 'Ended early'}
          totals={summaryTotals(record.durations)}
          sets={summarySets(snapshot.exercises, player)}
          save={summarySave(save)}
          onRetry={player.retrySave}
          onViewHistory={() =>
            save?.status === 'saved'
              ? guard.leaveWith(() => router.replace(workoutRoutes.session(save.sessionId)))
              : undefined
          }
          onDone={() => guard.leaveWith(leaveToTab)}
        />
      )}
      <Dialog {...guard.dialog} />
    </Screen>
  );
}
