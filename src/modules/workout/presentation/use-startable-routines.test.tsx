import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { createContainer } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { ListRoutinesToken, type ListRoutines } from '@modules/routines';
import { domainError } from '@shared/domain/domain-error';
import { err, ok } from '@shared/domain/result';
import { aRoutineListItem } from '@test/builders/routine-dtos.builder';

import { useStartableRoutines } from './use-startable-routines';

jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  // Outside a navigator in this hook test; screen tests cover the refresh on focus.
  useFocusEffect: () => undefined,
}));

const ready = aRoutineListItem().withId('demo').named('Demo circuit').build();
const otherReady = aRoutineListItem().withId('legs').named('Legs').build();
const draft = aRoutineListItem().withId('draft').named('').draft(3).build();

function wrapperWith(listRoutines: ListRoutines) {
  const container = createContainer().register(ListRoutinesToken, () => listRoutines);
  return function Wrapper({ children }: { readonly children: ReactNode }): ReactElement {
    return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
  };
}

describe('useStartableRoutines — what the Workout tab lists (S3-16)', () => {
  it('is loading until the routines are read', async () => {
    const { result } = await renderHook(() => useStartableRoutines(), {
      wrapper: wrapperWith(() => new Promise<never>(() => undefined)),
    });

    expect(result.current.state.status).toBe('loading');
  });

  it('lists only the Ready routines, in the use case order, and counts the drafts', async () => {
    const { result } = await renderHook(() => useStartableRoutines(), {
      wrapper: wrapperWith(() => Promise.resolve(ok([ready, draft, otherReady, draft]))),
    });

    await waitFor(() => expect(result.current.state.status).toBe('loaded'));
    expect(result.current.state).toEqual({
      status: 'loaded',
      value: { ready: [ready, otherReady], draftCount: 2 },
    });
  });

  it('fails with the use case error and loads again on reload', async () => {
    const answers = [err(domainError('routines.storageFailed', 'busy')), ok([ready])];
    const listRoutines: ListRoutines = () => Promise.resolve(answers.shift() ?? ok([]));
    const { result } = await renderHook(() => useStartableRoutines(), {
      wrapper: wrapperWith(listRoutines),
    });
    await waitFor(() => expect(result.current.state.status).toBe('failed'));

    result.current.reload();

    await waitFor(() => expect(result.current.state.status).toBe('loaded'));
  });
});
