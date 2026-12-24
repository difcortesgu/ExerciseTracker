import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { createContainer } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { domainError } from '@shared/domain/domain-error';
import { err, ok, type Result } from '@shared/domain/result';
import { FakeWorkoutSession } from '@test/fakes/fake-workout-session';
import { aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';

import { StartWorkoutToken, type StartWorkout } from '../application/start-workout';
import { unfinishedWorkout, type StartWorkoutError } from '../application/workout-errors';
import type { WorkoutSession } from '../application/session/workout-session';

import { useStartedWorkout } from './use-started-workout';

const ROUTINE_ID = 'demo';

function wrapperWith(startWorkout: StartWorkout) {
  const container = createContainer().register(StartWorkoutToken, () => startWorkout);
  return function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
    return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
  };
}

const newSession = () => new FakeWorkoutSession(aWorkoutSnapshot().build());
const starting =
  (outcome: Result<WorkoutSession, StartWorkoutError>): StartWorkout =>
  () =>
    Promise.resolve(outcome);

describe('useStartedWorkout — starts the routine of the player route (S3-16, S3-17)', () => {
  it('is starting until the session is there, then hands it over', async () => {
    const session = newSession();
    let arrive: (outcome: Result<WorkoutSession, StartWorkoutError>) => void = () => undefined;
    const slow: StartWorkout = () => new Promise((resolve) => (arrive = resolve));

    const { result } = await renderHook(() => useStartedWorkout(ROUTINE_ID), {
      wrapper: wrapperWith(slow),
    });
    expect(result.current.status).toBe('starting');
    arrive(ok(session));

    await waitFor(() => expect(result.current).toEqual({ status: 'started', session }));
  });

  it('starts the routine named by the route', async () => {
    const startWorkout = jest.fn(starting(ok(newSession())));

    await renderHook(() => useStartedWorkout(ROUTINE_ID), { wrapper: wrapperWith(startWorkout) });

    await waitFor(() => expect(startWorkout).toHaveBeenCalledWith(ROUTINE_ID));
  });

  it('disposes the session when the screen goes away', async () => {
    const session = newSession();
    const { result, unmount } = await renderHook(() => useStartedWorkout(ROUTINE_ID), {
      wrapper: wrapperWith(starting(ok(session))),
    });
    await waitFor(() => expect(result.current.status).toBe('started'));

    await unmount();

    expect(session.disposeCount).toBe(1);
  });

  it('disposes a session that arrives after the screen went away', async () => {
    const session = newSession();
    let arrive: (outcome: Result<WorkoutSession, StartWorkoutError>) => void = () => undefined;
    const slow: StartWorkout = () => new Promise((resolve) => (arrive = resolve));
    const { unmount } = await renderHook(() => useStartedWorkout(ROUTINE_ID), {
      wrapper: wrapperWith(slow),
    });
    await unmount();

    arrive(ok(session));

    await waitFor(() => expect(session.disposeCount).toBe(1));
  });

  it.each([
    [domainError('routines.notFound', 'gone'), 'Routine not found'],
    [domainError('routines.notReady', 'draft'), "This routine can't be started: it has problems"],
    [domainError('workout.alreadyRunning', 'busy'), 'Another workout is already running.'],
    [domainError('workout.journalStorage', 'io'), 'The workout could not be checked. Try again.'],
    [
      domainError('routines.storageFailed', 'busy'),
      'This workout could not be started. Try again.',
    ],
  ] as const)('fails with a readable message for %o', async (error, message) => {
    const { result } = await renderHook(() => useStartedWorkout(ROUTINE_ID), {
      wrapper: wrapperWith(starting(err(error as StartWorkoutError))),
    });

    await waitFor(() => expect(result.current).toEqual({ status: 'failed', message }));
  });

  it('hands over to the resume prompt when an unfinished workout blocks the start (B4-2)', async () => {
    const { result } = await renderHook(() => useStartedWorkout(ROUTINE_ID), {
      wrapper: wrapperWith(starting(err(unfinishedWorkout()))),
    });

    await waitFor(() => expect(result.current).toEqual({ status: 'unfinished' }));
  });

  it('says "Routine not found" for an invalid id, without starting anything', async () => {
    const startWorkout = jest.fn(starting(ok(newSession())));

    const { result } = await renderHook(() => useStartedWorkout(''), {
      wrapper: wrapperWith(startWorkout),
    });

    expect(result.current).toEqual({ status: 'failed', message: 'Routine not found' });
    expect(startWorkout).not.toHaveBeenCalled();
  });
});
