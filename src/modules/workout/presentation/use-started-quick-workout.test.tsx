import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { createContainer } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { domainError } from '@shared/domain/domain-error';
import { err } from '@shared/domain/result';
import { FakeStartWorkout } from '@test/fakes/fake-start-workout';

import {
  StartQuickWorkoutToken,
  type StartQuickWorkout,
} from '../application/quick/start-quick-workout';

import { useStartedQuickWorkout } from './use-started-quick-workout';

function wrapperWith(startQuickWorkout: StartQuickWorkout) {
  const container = createContainer().register(StartQuickWorkoutToken, () => startQuickWorkout);
  return function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
    return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
  };
}

describe('useStartedQuickWorkout — refused starts (B4-2)', () => {
  it('hands over to the resume prompt when an unfinished workout blocks the start', async () => {
    const fake = new FakeStartWorkout().withUnfinishedWorkout();

    const { result } = await renderHook(() => useStartedQuickWorkout(), {
      wrapper: wrapperWith(fake.startQuickWorkout),
    });

    await waitFor(() => expect(result.current).toEqual({ status: 'unfinished' }));
  });

  it.each([
    [domainError('workout.alreadyRunning', 'busy'), 'Another workout is already running.'],
    [domainError('workout.journalStorage', 'io'), 'The workout could not be checked. Try again.'],
  ] as const)('fails with a readable message for %o', async (error, message) => {
    const { result } = await renderHook(() => useStartedQuickWorkout(), {
      wrapper: wrapperWith(() => Promise.resolve(err(error as never))),
    });

    await waitFor(() => expect(result.current).toEqual({ status: 'failed', message }));
  });
});
