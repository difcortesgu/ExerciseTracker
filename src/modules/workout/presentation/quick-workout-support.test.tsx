import '@test/support/routine-animation-harness';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { createContainer } from '@core/di/container';
import { GetExerciseReferencesToken } from '@modules/exercises';
import { GetUnitPreferencesToken } from '@modules/settings';
import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { anExerciseListItem } from '@test/builders/exercise-dtos.builder';
import { aRepsWorkStep } from '@test/builders/timeline.builder';
import { FakeExerciseReferences } from '@test/fakes/fake-exercise-references';
import { aQuickWorkoutFixture } from '@test/support/quick-workout-fixture';
import { withRoutineContainer } from '@test/support/routine-app-harness';

import type { QuickExerciseEntry } from '../application/quick/quick-workout-session';
import {
  StartQuickWorkoutToken,
  type StartQuickWorkout,
} from '../application/quick/start-quick-workout';
import { EMPTY_SET_LOG_VALUES } from '../domain/set-log';

import { QuickSetSheet } from './quick-set-sheet';
import { QuickWorkoutScreen } from './quick-workout-screen';
import { useQuickWorkoutPlayer, type QuickWorkoutView } from './use-quick-workout-player';

const METRIC = { weight: 'kg', distance: 'metric' } as const;
const pushups = aRepsWorkStep().exercise;

function containerWith(references: FakeExerciseReferences, start?: StartQuickWorkout) {
  const container = createContainer()
    .register(GetExerciseReferencesToken, () => references.getExerciseReferences)
    .register(GetUnitPreferencesToken, () => () => Promise.resolve(ok(METRIC)));
  return start === undefined ? container : container.register(StartQuickWorkoutToken, () => start);
}

describe('QuickSetSheet', () => {
  const entry: QuickExerciseEntry = {
    exercise: pushups,
    fields: ['reps', 'rpe'],
    sets: [],
    nextValues: EMPTY_SET_LOG_VALUES,
  };

  it('says the set could not be saved for a failure that belongs to no field', async () => {
    await render(
      <QuickSetSheet
        entry={entry}
        subtitle="Set 1"
        values={EMPTY_SET_LOG_VALUES}
        units={METRIC}
        onSave={() => err(domainError('workout.quickWorkoutFinished', 'finished'))}
        onClose={() => undefined}
      />,
      { wrapper: withRoutineContainer(containerWith(new FakeExerciseReferences())) },
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('This set could not be saved.')).toBeOnTheScreen();
  });
});

describe('QuickWorkoutScreen — starting (S4-18)', () => {
  const route = (start: StartQuickWorkout) =>
    renderRouter(
      { index: () => <Text>Workout tab</Text>, 'workout/quick': QuickWorkoutScreen },
      {
        initialUrl: '/workout/quick',
        wrapper: withRoutineContainer(containerWith(new FakeExerciseReferences(), start)),
      },
    );

  it('shows a loading state while the workout starts', async () => {
    await route(() => new Promise<never>(() => undefined));

    expect(screen.getByLabelText('Starting workout')).toBeOnTheScreen();
  });

  it('says another workout is running, with a way back', async () => {
    await route(() =>
      Promise.resolve(err(domainError('workout.alreadyRunning', 'Another workout is running.'))),
    );

    expect(await screen.findByText('Another workout is already running.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByText('Workout tab')).toBeOnTheScreen();
  });

  it('ignores a start failure that arrives after the screen was left', async () => {
    let failStart: () => void = () => undefined;
    await route(
      () =>
        new Promise((resolve) => {
          failStart = () =>
            resolve(err(domainError('workout.alreadyRunning', 'Another workout is running.')));
        }),
    );

    await screen.unmount();
    await act(async () => failStart());

    expect(screen.queryByText('Another workout is already running.')).not.toBeOnTheScreen();
  });

  it('releases a workout that started after the screen was left', async () => {
    const fixture = aQuickWorkoutFixture();
    let finishStart: () => void = () => undefined;
    await route(
      () =>
        new Promise((resolve) => {
          finishStart = () => resolve(ok(fixture.start()));
        }),
    );

    await screen.unmount();
    await act(async () => finishStart());

    expect(fixture.disposals).toBe(1);
  });
});

describe('useQuickWorkoutPlayer — adding an exercise (S4-18)', () => {
  /** Renders the hook in a route (it reads the units on focus) and returns what it shows. */
  const addTo = async (references: FakeExerciseReferences) => {
    const session = aQuickWorkoutFixture().start();
    let latest: QuickWorkoutView | null = null;
    function Probe() {
      latest = useQuickWorkoutPlayer(session);
      return <Text>Probe</Text>;
    }
    await renderRouter(
      { index: Probe },
      { initialUrl: '/', wrapper: withRoutineContainer(containerWith(references)) },
    );
    const current = () => {
      if (latest === null) throw new Error('The hook did not render.');
      return latest as QuickWorkoutView;
    };
    await act(async () =>
      current().addExercise(
        anExerciseListItem().with({ id: pushups.id, name: pushups.name }).build(),
      ),
    );
    return current();
  };

  it('adds the exercise with the metrics it tracks', async () => {
    const view = await addTo(
      new FakeExerciseReferences([
        {
          id: pushups.id,
          name: pushups.name,
          isCustom: false,
          isArchived: false,
          trackedMetrics: ['reps'],
        },
      ]),
    );

    expect(view.addFailure).toBeNull();
    expect(view.snapshot.exercises.map(({ exercise }) => exercise.name)).toEqual([pushups.name]);
  });

  it('says it could not be added when the library does not know the exercise', async () => {
    const view = await addTo(new FakeExerciseReferences());

    expect(view.addFailure).toBe('That exercise could not be added. Try again.');
    expect(view.snapshot.exercises).toEqual([]);
  });
});
