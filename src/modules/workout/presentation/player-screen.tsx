import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, type ReactElement } from 'react';
import { AccessibilityInfo, ScrollView, View } from 'react-native';

import {
  BodyText,
  Button,
  countText,
  Dialog,
  ErrorState,
  LoadingState,
  Screen,
  useLeaveConfirmation,
  useTheme,
} from '@shared/ui';

import type { WorkoutSession } from '../application/session/workout-session';
import type { WorkoutNotice } from '../application/session/workout-snapshot';

import { PlayerControls } from './player-controls';
import { PlayerLogSheet } from './player-log-sheet';
import { announcementText, playerDisplay } from './player-texts';
import { StepDisplay } from './step-display';
import { useBackToWorkoutTab } from './use-back-to-workout-tab';
import { useStartedWorkout } from './use-started-workout';
import { useWorkoutPlayer, type WorkoutPlayer } from './use-workout-player';
import { workoutRoutes } from './workout-routes';
import { WorkoutSummary } from './workout-summary';

const NOTICE_TEXTS: Readonly<Record<WorkoutNotice, string>> = {
  voiceUnavailable: 'Voice cues unavailable on this phone',
  soundUnavailable: 'Sounds unavailable on this phone',
  lockScreenCuesRanOut: 'Lock-screen cues ran out during this long workout',
  progressNotSaved: 'Progress could not be saved; this workout cannot be resumed if the app closes',
};

/** Tells a screen reader about a step change or a pause once; the countdown is never announced. */
function useStepAnnouncement(player: WorkoutPlayer): void {
  const { snapshot, units } = player;
  const text = announcementText(snapshot, units);
  useEffect(() => {
    if (text !== null) AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}

const endMessage = (loggedSets: number): string =>
  `Your ${countText(loggedSets, 'logged set')} ${loggedSets === 1 ? 'is' : 'are'} shown in the summary.`;

function RunningPlayer({
  player,
  onEnd,
}: {
  readonly player: WorkoutPlayer;
  readonly onEnd: () => void;
}): ReactElement {
  const { spacing } = useTheme();
  const router = useRouter();
  const { snapshot, units } = player;
  const display = playerDisplay(snapshot, units);
  return (
    <>
      <Button label="End workout" variant="secondary" onPress={onEnd} />
      {snapshot.backgroundCues === 'off' ? (
        <View style={{ gap: spacing.small }}>
          <BodyText tone="textMuted">Lock-screen cues are off</BodyText>
          <Button
            label="Open Settings"
            variant="secondary"
            onPress={() => router.push(workoutRoutes.settings())}
          />
        </View>
      ) : null}
      {snapshot.notices.map((notice) => (
        <BodyText key={notice} tone="textMuted">
          {NOTICE_TEXTS[notice]}
        </BodyText>
      ))}
      <ScrollView contentContainerStyle={{ gap: spacing.medium }}>
        {display === null ? null : <StepDisplay {...display} />}
        {player.refusal === null ? null : <BodyText>{player.refusal}</BodyText>}
      </ScrollView>
      {snapshot.logSheet === null ? null : (
        <PlayerLogSheet
          key={snapshot.logSheet.stepIndex}
          entry={snapshot.logSheet}
          units={units}
          onSave={player.saveSet}
          onSaved={player.closeLogSheet}
          onClose={player.closeLogSheet}
        />
      )}
      <PlayerControls
        enabled={player.enabled}
        paused={snapshot.phase === 'paused'}
        onPause={player.pause}
        onResume={player.resume}
        onSkip={player.skip}
        onBack={player.back}
        onDone={player.done}
      />
    </>
  );
}

/** The running or finished workout of a session (also the resumed one, S4-19). */
export function StartedPlayer({ session }: { readonly session: WorkoutSession }): ReactElement {
  const player = useWorkoutPlayer(session);
  const leaveToTab = useBackToWorkoutTab();
  const router = useRouter();
  const { snapshot } = player;
  const guard = useLeaveConfirmation({
    shouldConfirm: snapshot.record === null,
    title: 'End workout?',
    message: endMessage(player.loggedSetCount),
    confirmLabel: 'End',
    stayLabel: 'Keep going',
    onConfirm: player.endWorkout,
    // "End" shows the summary on this screen instead of leaving it (Q9).
    leaveAfterConfirm: false,
  });
  useStepAnnouncement(player);

  return (
    <Screen>
      {snapshot.record !== null ? (
        <WorkoutSummary
          snapshot={snapshot}
          units={player.units}
          onRetry={player.retrySave}
          onViewHistory={(sessionId) =>
            guard.leaveWith(() => router.replace(workoutRoutes.session(sessionId)))
          }
          onDone={() => guard.leaveWith(leaveToTab)}
        />
      ) : null}
      {snapshot.record === null ? <RunningPlayer player={player} onEnd={guard.ask} /> : null}
      <Dialog {...guard.dialog} />
    </Screen>
  );
}

/**
 * The player route (`app/workout/[routineId].tsx`, S3-16 to S3-20): starts the routine, shows the
 * running workout (step, countdown, controls, log sheet) and, once finished, the summary. Leaving
 * while running asks first (S3-02); the session lives as long as this screen (A2).
 */
export function WorkoutPlayerScreen(): ReactElement {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const started = useStartedWorkout(routineId);
  const back = useBackToWorkoutTab();

  switch (started.status) {
    case 'starting':
      return (
        <Screen>
          <LoadingState label="Starting workout" />
        </Screen>
      );
    case 'unfinished':
      // B4-2: the Workout tab re-reads the journal on focus and shows "Resume workout?".
      return <Redirect href={workoutRoutes.tab()} />;
    case 'failed':
      return (
        <Screen>
          <ErrorState title="Could not start the workout" message={started.message} />
          <Button label="Back" onPress={back} />
        </Screen>
      );
    case 'started':
      return <StartedPlayer session={started.session} />;
  }
}
