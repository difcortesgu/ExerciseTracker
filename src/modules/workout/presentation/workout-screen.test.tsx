import '@test/support/routine-animation-harness';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { createContainer } from '@core/di/container';
import { ListRoutinesToken, type ListRoutines, type RoutineListItem } from '@modules/routines';
import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { aRoutineListItem } from '@test/builders/routine-dtos.builder';
import { aResumableWorkout, FakeResumeWorkout } from '@test/fakes/fake-resume-workout';
import { withRoutineContainer } from '@test/support/routine-app-harness';

import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  SaveInterruptedWorkoutToken,
} from '../application/resume/resume-workout';

import { WorkoutScreen } from './workout-screen';

const demo = aRoutineListItem().withId('demo').named('Demo circuit').build();
const legs = aRoutineListItem().withId('legs').named('Legs').build();
const draft = aRoutineListItem().withId('draft').named('').draft(3).build();

async function renderTab(
  listRoutines: ListRoutines,
  resume: FakeResumeWorkout = new FakeResumeWorkout(null),
) {
  const container = createContainer()
    .register(ListRoutinesToken, () => listRoutines)
    .register(FindResumableWorkoutToken, () => resume.findResumableWorkout)
    .register(DiscardWorkoutToken, () => resume.discardWorkout)
    .register(SaveInterruptedWorkoutToken, () => resume.saveInterruptedWorkout);
  return renderRouter(
    {
      index: WorkoutScreen,
      routines: () => <Text>Routines tab</Text>,
      'workout/[routineId]': () => <Text>Player</Text>,
      'workout/quick': () => <Text>Quick workout player</Text>,
      'workout/resume': () => <Text>Resumed workout</Text>,
    },
    { initialUrl: '/', wrapper: withRoutineContainer(container) },
  );
}

const listing =
  (...items: readonly RoutineListItem[]): ListRoutines =>
  () =>
    Promise.resolve(ok(items));

describe('WorkoutScreen — quick workout and resume (S4-18, S4-19)', () => {
  it('starts a quick workout from a button, also when there are no routines', async () => {
    await renderTab(listing());

    await fireEvent.press(await screen.findByRole('button', { name: 'Quick workout' }));

    expect(await screen.findByText('Quick workout player')).toBeOnTheScreen();
  });

  it('asks to resume an unfinished workout when the tab opens', async () => {
    await renderTab(listing(demo), new FakeResumeWorkout(aResumableWorkout()));

    expect(await screen.findByRole('header', { name: 'Resume workout?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));

    expect(await screen.findByText('Resumed workout')).toBeOnTheScreen();
  });
});

describe('WorkoutScreen — the Workout tab (S3-16)', () => {
  it('shows a loading state while the routines are read', async () => {
    await renderTab(() => new Promise<never>(() => undefined));

    expect(screen.getByLabelText('Loading routines')).toBeOnTheScreen();
  });

  it('lists the Ready routines with their estimated duration, and no placeholder', async () => {
    await renderTab(listing(demo, legs));

    expect(
      await screen.findByRole('button', { name: 'Demo circuit, about 8 min' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Legs, about 8 min' })).toBeOnTheScreen();
    expect(screen.queryByText(/coming soon/i)).not.toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Workout' })).toBeOnTheScreen();
  });

  it('names a ready routine without a name "Untitled routine"', async () => {
    await renderTab(listing(aRoutineListItem().withId('blank').named('').build()));

    expect(
      await screen.findByRole('button', { name: 'Untitled routine, about 8 min' }),
    ).toBeOnTheScreen();
  });

  it('does not list drafts but points to the Routines tab for them', async () => {
    await renderTab(listing(demo, draft, draft));

    const pointer = await screen.findByRole('button', {
      name: '2 routines need fixing in Routines',
    });
    expect(screen.queryByRole('button', { name: /Untitled routine/ })).not.toBeOnTheScreen();

    await fireEvent.press(pointer);

    expect(await screen.findByText('Routines tab')).toBeOnTheScreen();
  });

  it('shows an empty state with a way to the Routines tab when nothing is ready', async () => {
    await renderTab(listing(draft));

    expect(await screen.findByText('No ready routines yet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Go to Routines' }));

    expect(await screen.findByText('Routines tab')).toBeOnTheScreen();
  });

  it('shows the error with Retry, and loads again', async () => {
    const answers = [err(domainError('routines.storageFailed', 'busy')), ok([demo])];
    await renderTab(() => Promise.resolve(answers.shift() ?? ok([])));

    expect(await screen.findByText('Could not load routines')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('button', { name: /^Demo circuit/ })).toBeOnTheScreen();
  });

  it('asks to confirm before opening the player, and Cancel stays on the tab', async () => {
    await renderTab(listing(demo));

    await fireEvent.press(await screen.findByRole('button', { name: /^Demo circuit/ }));
    expect(await screen.findByText("Start 'Demo circuit'?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByText("Start 'Demo circuit'?")).not.toBeOnTheScreen();
    expect(screen.queryByText('Player')).not.toBeOnTheScreen();
  });

  it('closes the confirmation when it is dismissed (Android back) and stays on the tab', async () => {
    await renderTab(listing(demo));

    await fireEvent.press(await screen.findByRole('button', { name: /^Demo circuit/ }));
    expect(await screen.findByText("Start 'Demo circuit'?")).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('dialog'), 'requestClose');

    expect(screen.queryByText("Start 'Demo circuit'?")).not.toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('opens the player of the routine after Start', async () => {
    await renderTab(listing(demo));

    await fireEvent.press(await screen.findByRole('button', { name: /^Demo circuit/ }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Start' }));

    expect(await screen.findByText('Player')).toBeOnTheScreen();
    expect(screen).toHavePathname('/workout/demo');
  });
});
