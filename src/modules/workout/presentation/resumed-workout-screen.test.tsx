import '@test/support/routine-animation-harness';
import { act, renderRouter, screen, fireEvent } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { createContainer } from '@core/di/container';
import { GetExerciseReferencesToken } from '@modules/exercises';
import { GetUnitPreferencesToken } from '@modules/settings';
import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';
import { aResumableWorkout, FakeResumeWorkout } from '@test/fakes/fake-resume-workout';
import { FakeWorkoutSession } from '@test/fakes/fake-workout-session';
import { withRoutineContainer } from '@test/support/routine-app-harness';
import { aQuickWorkoutFixture } from '@test/support/quick-workout-fixture';

import {
  ResumeWorkoutToken,
  type ResumedWorkout,
  type ResumeWorkout,
} from '../application/resume/resume-workout';

import { ResumedWorkoutScreen } from './resumed-workout-screen';

async function renderResumed(resume: ResumeWorkout) {
  const container = createContainer()
    .register(ResumeWorkoutToken, () => resume)
    .register(GetExerciseReferencesToken, () => () => Promise.resolve(ok(new Map())))
    .register(
      GetUnitPreferencesToken,
      () => () => Promise.resolve(ok({ weight: 'kg', distance: 'metric' } as const)),
    );
  return renderRouter(
    { index: () => <Text>Workout tab</Text>, 'workout/resume': ResumedWorkoutScreen },
    { initialUrl: '/workout/resume', wrapper: withRoutineContainer(container) },
  );
}

const resuming = (workout: ResumedWorkout) => () => Promise.resolve(ok(workout));

describe('ResumedWorkoutScreen (S4-19)', () => {
  it('shows a loading state while the workout is rebuilt', async () => {
    await renderResumed(() => new Promise<never>(() => undefined));

    expect(screen.getByLabelText('Resuming workout')).toBeOnTheScreen();
  });

  it('continues a timed workout in the player, at the step the journal restored', async () => {
    const session = new FakeWorkoutSession(
      aWorkoutSnapshot().allowing('pause', 'skip', 'back', 'end').build(),
    );
    await renderResumed(resuming({ kind: 'timed', session }));

    expect(await screen.findByRole('button', { name: 'Pause' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'End workout' })).toBeOnTheScreen();
  });

  it('continues a quick workout with the sets logged so far', async () => {
    const fixture = aQuickWorkoutFixture();
    await renderResumed(resuming({ kind: 'quick', session: fixture.start() }));

    expect(await screen.findByRole('button', { name: 'Add exercise' })).toBeOnTheScreen();
  });

  it('releases the resumed workout when the screen is left', async () => {
    const fixture = aQuickWorkoutFixture();
    await renderResumed(resuming({ kind: 'quick', session: fixture.start() }));
    await screen.findByRole('button', { name: 'Add exercise' });

    await screen.unmount();

    expect(fixture.disposals).toBe(1);
  });

  it('releases a workout that was rebuilt after the screen was left', async () => {
    const fixture = aQuickWorkoutFixture();
    let finishResume: () => void = () => undefined;
    await renderResumed(
      () =>
        new Promise((resolve) => {
          finishResume = () => resolve(ok({ kind: 'quick', session: fixture.start() }));
        }),
    );

    await screen.unmount();
    await act(async () => finishResume());

    expect(fixture.disposals).toBe(1);
  });

  it('says there is nothing to resume when the journal is gone, with a way back', async () => {
    const resume = new FakeResumeWorkout(aResumableWorkout());
    await renderResumed(resume.resumeWorkout);

    expect(await screen.findByText('There is no workout to resume any more.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
  });

  it('says it could not be resumed for any other failure', async () => {
    await renderResumed(() =>
      Promise.resolve(err(domainError('workout.journalCorrupt', 'The journal cannot be read.'))),
    );

    expect(
      await screen.findByText('The workout could not be resumed. Try again.'),
    ).toBeOnTheScreen();
  });
});
