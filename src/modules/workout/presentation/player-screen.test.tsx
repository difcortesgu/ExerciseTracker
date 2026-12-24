import '@test/support/routine-animation-harness';
import { router, useLocalSearchParams } from 'expo-router';
import { act, cleanup, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Text } from 'react-native';

import { createContainer } from '@core/di/container';
import { GetUnitPreferencesToken } from '@modules/settings';
import { domainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';
import {
  aCompletedSetLog,
  aCompletedSetLogEntry,
  aSetLogEntry,
  aSkippedSetLog,
} from '@test/builders/set-log.builder';
import { aRepsWorkStep, aRound } from '@test/builders/timeline.builder';
import {
  aSessionSaveFailure,
  aWorkoutRecord,
  aWorkoutSnapshot,
} from '@test/builders/workout-snapshot.builder';
import { parseSessionId } from '@shared/domain/ids';
import { unwrap } from '@test/support/unwrap';
import { FakeWorkoutSession } from '@test/fakes/fake-workout-session';
import { withRoutineContainer } from '@test/support/routine-app-harness';

import { StartWorkoutToken, type StartWorkout } from '../application/start-workout';
import type { StartWorkoutError } from '../application/workout-errors';
import type { WorkoutSession } from '../application/session/workout-session';

import { WorkoutPlayerScreen } from './player-screen';

const running = () => aWorkoutSnapshot().allowing('pause', 'skip', 'back', 'end');
const squats = aRepsWorkStep({ rounds: [aRound('circuit', 1, 3)] });
const sheet = () => aCompletedSetLogEntry(squats, aCompletedSetLog({ step: squats, stepIndex: 3 }));

async function openPlayer(
  start: StartWorkout | FakeWorkoutSession,
  units = { weight: 'kg', distance: 'metric' } as const,
) {
  const startWorkout: StartWorkout =
    start instanceof FakeWorkoutSession ? () => Promise.resolve(ok(start)) : start;
  const container = createContainer()
    .register(StartWorkoutToken, () => startWorkout)
    .register(GetUnitPreferencesToken, () => () => Promise.resolve(ok(units)));
  await renderRouter(
    {
      index: () => <Text>Workout tab</Text>,
      'workout/[routineId]': WorkoutPlayerScreen,
      'history/[sessionId]': () => <SessionStandIn />,
      '(tabs)/settings': () => <Text>Settings tab</Text>,
    },
    { initialUrl: '/', wrapper: withRoutineContainer(container) },
  );
  await act(() => router.push('/workout/demo'));
}

function SessionStandIn() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  return <Text>{`Session ${sessionId}`}</Text>;
}

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));

afterEach(async () => {
  await cleanup();
});

describe('WorkoutPlayerScreen — loading and failures (S3-16, S3-17)', () => {
  it('goes to the Workout tab on Back when the player was opened directly (deep link)', async () => {
    const failed: Result<WorkoutSession, StartWorkoutError> = err({
      ...domainError('routines.notReady', 'draft'),
      issues: [],
    });
    const container = createContainer()
      .register(StartWorkoutToken, () => () => Promise.resolve(failed))
      .register(
        GetUnitPreferencesToken,
        () => () => Promise.resolve(ok({ weight: 'kg', distance: 'metric' } as const)),
      );
    await renderRouter(
      {
        index: () => <Text>Workout tab</Text>,
        'workout/[routineId]': WorkoutPlayerScreen,
        'history/[sessionId]': () => <SessionStandIn />,
      },
      { initialUrl: '/workout/demo', wrapper: withRoutineContainer(container) },
    );

    await press('Back');

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('shows a loading state while the workout starts', async () => {
    await openPlayer(() => new Promise<never>(() => undefined));

    expect(await screen.findByLabelText('Starting workout')).toBeOnTheScreen();
  });

  it('shows the start error with Back to the Workout tab, and nothing runs', async () => {
    const failed: Result<WorkoutSession, StartWorkoutError> = err({
      ...domainError('routines.notReady', 'draft'),
      issues: [],
    });
    await openPlayer(() => Promise.resolve(failed));

    expect(
      await screen.findByText("This routine can't be started: it has problems"),
    ).toBeOnTheScreen();
    await press('Back');

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
  });
});

describe('WorkoutPlayerScreen — the running player (S3-17, S3-18)', () => {
  it('shows the step, its countdown and the Next line from the snapshot', async () => {
    await openPlayer(new FakeWorkoutSession(running().withRemaining(39, 40).build()));

    expect(await screen.findByRole('header', { name: 'Pushups' })).toBeOnTheScreen();
    expect(screen.getByLabelText('0:39 remaining')).toBeOnTheScreen();
    expect(screen.getByText('Next: Rest 20 s')).toBeOnTheScreen();
  });

  it('follows the session as the countdown moves', async () => {
    const session = new FakeWorkoutSession(
      running().withRemaining(39, 40).build(),
      running().withRemaining(38, 40).build(),
    );
    await openPlayer(session);
    await screen.findByLabelText('0:39 remaining');

    await act(async () => session.showNext());

    expect(screen.getByLabelText('0:38 remaining')).toBeOnTheScreen();
  });

  it('dispatches each control as a command and disables the ones the snapshot does not allow', async () => {
    const session = new FakeWorkoutSession(running().build());
    await openPlayer(session);

    await press('Pause');
    await press('Skip');
    await press('Back');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    expect(session.dispatched).toEqual([{ type: 'pause' }, { type: 'skip' }, { type: 'back' }]);
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
  });

  it('offers Resume and shows "Paused" while paused', async () => {
    const session = new FakeWorkoutSession(
      running().inPhase('paused').allowing('resume', 'skip', 'back', 'end').build(),
    );
    await openPlayer(session);

    expect(await screen.findByLabelText('Paused')).toBeOnTheScreen();
    await press('Resume');

    expect(session.dispatched).toEqual([{ type: 'resume' }]);
  });

  it('says lock-screen cues are off and links to Settings, without asking for any permission', async () => {
    await openPlayer(new FakeWorkoutSession(running().withBackgroundCues('off').build()));

    expect(await screen.findByText('Lock-screen cues are off')).toBeOnTheScreen();
    await press('Open Settings');

    expect(await screen.findByText('Settings tab')).toBeOnTheScreen();
  });

  it('shows no note about lock-screen cues when they are on', async () => {
    await openPlayer(new FakeWorkoutSession(running().withBackgroundCues('on').build()));

    await screen.findByRole('button', { name: 'End workout' });
    expect(screen.queryByText('Lock-screen cues are off')).not.toBeOnTheScreen();
  });

  it('tells when the lock-screen cues ran out during a long workout', async () => {
    await openPlayer(
      new FakeWorkoutSession(
        running().withBackgroundCues('on').withNotices('lockScreenCuesRanOut').build(),
      ),
    );

    expect(
      await screen.findByText('Lock-screen cues ran out during this long workout'),
    ).toBeOnTheScreen();
  });

  it('shows a one-line hint when cues are unavailable, and keeps running', async () => {
    await openPlayer(new FakeWorkoutSession(running().withNotices('voiceUnavailable').build()));

    expect(await screen.findByText('Voice cues unavailable on this phone')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Pushups' })).toBeOnTheScreen();
  });

  it('announces a step change once, not every second', async () => {
    // The React Native Jest setup already mocks it, so earlier tests' calls are still recorded.
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    const session = new FakeWorkoutSession(
      running().atDemoStep(2).withRemaining(20, 20).build(),
      running().atDemoStep(2).withRemaining(19, 20).build(),
      running().atDemoStep(3).withElapsed(0).build(),
    );
    await openPlayer(session);
    await screen.findByRole('header', { name: 'Rest' });

    await act(async () => session.showNext());
    await act(async () => session.showNext());

    expect(announce.mock.calls.map(([text]) => text)).toEqual([
      'Rest, 20 seconds. Next: Bodyweight Squat · 12 reps',
      'Bodyweight Squat, 12 reps. Next: Rest 1 min 30 s',
    ]);
  });

  it('releases the workout when the screen is left', async () => {
    const session = new FakeWorkoutSession(aWorkoutSnapshot().finished().build());
    await openPlayer(session);
    await screen.findByText('Completed');

    await act(() => router.back());

    expect(session.disposeCount).toBe(1);
  });
});

describe('WorkoutPlayerScreen — ending the workout (S3-18)', () => {
  const withSets = () =>
    running()
      .withSetLogs(aSetLogEntry(squats, aCompletedSetLog({ step: squats })))
      .build();

  it('asks first, naming the logged sets, and keeps going on request', async () => {
    const session = new FakeWorkoutSession(withSets());
    await openPlayer(session);

    await press('End workout');

    expect(await screen.findByText('End workout?')).toBeOnTheScreen();
    expect(screen.getByText('Your 1 logged set is shown in the summary.')).toBeOnTheScreen();
    await press('Keep going');
    expect(session.dispatched).toEqual([]);
    expect(screen.queryByText('End workout?')).not.toBeOnTheScreen();
  });

  it('ends the workout on confirm and stays to show the summary', async () => {
    const session = new FakeWorkoutSession(withSets());
    await openPlayer(session);

    await press('End workout');
    await press('End');

    expect(session.dispatched).toEqual([{ type: 'end' }]);
    expect(screen.getByRole('header', { name: 'Pushups' })).toBeOnTheScreen();
  });

  it('asks on Android back too, and does not leave until confirmed', async () => {
    const session = new FakeWorkoutSession(withSets());
    await openPlayer(session);

    await act(() => router.back());

    expect(await screen.findByText('End workout?')).toBeOnTheScreen();
    expect(screen.queryByText('Workout tab')).not.toBeOnTheScreen();
  });

  it('does not ask any more once the workout is finished', async () => {
    const session = new FakeWorkoutSession(aWorkoutSnapshot().finished().build());
    await openPlayer(session);
    await screen.findByText('Completed');

    await act(() => router.back());

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
  });
});

describe('WorkoutPlayerScreen — quick set logging (S3-19)', () => {
  it('opens the log sheet for the set, prefilled, with the countdown still visible', async () => {
    await openPlayer(new FakeWorkoutSession(running().withLogSheet(sheet()).build()));

    const logSheet = await screen.findByLabelText('Log set');
    expect(within(logSheet).getByRole('header', { name: 'Bodyweight Squat' })).toBeOnTheScreen();
    expect(within(logSheet).getByText('Round 1/3')).toBeOnTheScreen();
    expect(within(logSheet).getByLabelText('Reps')).toHaveDisplayValue('12');
    expect(screen.getByLabelText('0:40 remaining')).toBeOnTheScreen();
  });

  it('stores the edited values on Save', async () => {
    const session = new FakeWorkoutSession(running().withLogSheet(sheet()).build());
    await openPlayer(session);

    await fireEvent.changeText(await screen.findByLabelText('Reps'), '10');
    await press('Save');

    expect(session.loggedSets).toHaveLength(1);
    expect(session.loggedSets[0]).toMatchObject({ stepIndex: 3, values: { reps: 10 } });
  });

  it('keeps the sheet and shows the domain message when the values are invalid', async () => {
    const invalid = {
      ...domainError('workout.invalidSetLog', 'bad'),
      issues: [{ field: 'reps' as const, reason: 'outOfRange' as const }],
    };
    const session = new FakeWorkoutSession(running().withLogSheet(sheet()).build()).respondToLogSet(
      invalid,
    );
    await openPlayer(session);

    await press('Save');

    expect(await screen.findByText('Enter reps between 0 and 999.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Log set')).toBeOnTheScreen();
  });

  it('shows a general message and keeps the sheet when the set can no longer be saved', async () => {
    const session = new FakeWorkoutSession(running().withLogSheet(sheet()).build()).respondToLogSet(
      domainError('workout.unknownSetLog', 'gone'),
    );
    await openPlayer(session);

    await press('Save');

    expect(await screen.findByText('This set could not be saved.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Log set')).toBeOnTheScreen();
  });

  it('closes the sheet on Close and keeps the prefilled values', async () => {
    const session = new FakeWorkoutSession(running().withLogSheet(sheet()).build());
    await openPlayer(session);

    await press('Close');

    expect(session.closedLogSheets).toBe(1);
    expect(session.loggedSets).toEqual([]);
  });

  it('removes the sheet when the session closes it', async () => {
    const session = new FakeWorkoutSession(
      running().withLogSheet(sheet()).build(),
      running().atDemoStep(3).build(),
    );
    await openPlayer(session);
    await screen.findByLabelText('Log set');

    await act(async () => session.showNext());

    expect(screen.queryByLabelText('Log set')).not.toBeOnTheScreen();
  });
});

describe('WorkoutPlayerScreen — the summary (S3-20)', () => {
  const finished = (reason: 'completed' | 'ended') =>
    aWorkoutSnapshot()
      .finished(aWorkoutRecord({ endReason: reason }))
      .withSetLogs(
        aSetLogEntry(
          squats,
          aCompletedSetLog({ step: squats, stepIndex: 3, values: { reps: 12, rpe: 8 } }),
        ),
        aSetLogEntry(squats, aSkippedSetLog({ step: squats, stepIndex: 6 })),
      )
      .build();

  it('shows the routine, "Completed", the totals and the sets with their values', async () => {
    await openPlayer(new FakeWorkoutSession(finished('completed')));

    expect(await screen.findByRole('header', { name: 'Demo circuit' })).toBeOnTheScreen();
    expect(screen.getByText('Completed')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total time 8 min')).toBeOnTheScreen();
    expect(screen.getByLabelText('Paused time 10 s')).toBeOnTheScreen();
    expect(screen.getByLabelText('Bodyweight Squat, Round 1/3: 12 reps · RPE 8')).toBeOnTheScreen();
    expect(screen.getByLabelText('Bodyweight Squat, Round 1/3: Skipped')).toBeOnTheScreen();
  });

  it('says "Ended early" for an ended workout', async () => {
    await openPlayer(new FakeWorkoutSession(finished('ended')));

    expect(await screen.findByText('Ended early')).toBeOnTheScreen();
  });

  it('says the workout is being saved, without a link to the history yet', async () => {
    await openPlayer(new FakeWorkoutSession(finished('completed')));

    expect(await screen.findByText('Saving to your history')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'View in History' })).not.toBeOnTheScreen();
  });

  it('shows the saved workout and opens it in the History', async () => {
    const snapshot = aWorkoutSnapshot()
      .finished()
      .withSave({ status: 'saved', sessionId: unwrap(parseSessionId('saved-1')) })
      .build();
    await openPlayer(new FakeWorkoutSession(snapshot));

    expect(await screen.findByText('Saved to your history')).toBeOnTheScreen();
    await press('View in History');

    expect(await screen.findByText('Session saved-1')).toBeOnTheScreen();
  });

  it('keeps the summary, says saving failed and retries on Retry', async () => {
    const session = new FakeWorkoutSession(
      aWorkoutSnapshot()
        .finished()
        .withSave({ status: 'failed', error: aSessionSaveFailure() })
        .build(),
    );
    await openPlayer(session);

    expect(await screen.findByText('This workout could not be saved.')).toBeOnTheScreen();
    await press('Retry');

    expect(session.saveRetries).toBe(1);
  });

  it('returns to the Workout tab on Done', async () => {
    await openPlayer(new FakeWorkoutSession(finished('completed')));

    await press('Done');

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
  });
});
