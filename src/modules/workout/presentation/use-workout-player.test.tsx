import { act, renderHook } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { createContainer } from '@core/di/container';
import { DependencyProvider } from '@core/presentation';
import { GetUnitPreferencesToken, type UnitPreferences } from '@modules/settings';
import { domainError } from '@shared/domain/domain-error';
import { ok } from '@shared/domain/result';
import { aCompletedSetLog, aSetLogEntry, aSkippedSetLog } from '@test/builders/set-log.builder';
import { aWorkoutSnapshot } from '@test/builders/workout-snapshot.builder';
import { FakeWorkoutSession } from '@test/fakes/fake-workout-session';

import { useWorkoutPlayer } from './use-workout-player';

jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  // Outside a navigator in this hook test; the units hook refreshes on focus in the screens.
  useFocusEffect: () => undefined,
}));

const POUNDS: UnitPreferences = { weight: 'lb', distance: 'imperial' };

function wrapper({ children }: { readonly children: ReactNode }): ReactElement {
  const container = createContainer().register(
    GetUnitPreferencesToken,
    () => () => Promise.resolve(ok(POUNDS)),
  );
  return <DependencyProvider resolver={container}>{children}</DependencyProvider>;
}

const running = () => aWorkoutSnapshot().allowing('pause', 'skip', 'end');

async function renderPlayer(session: FakeWorkoutSession) {
  return renderHook(() => useWorkoutPlayer(session), { wrapper });
}

describe('useWorkoutPlayer — the running workout as the player shows it (S3-17 to S3-20)', () => {
  it('shows the session snapshot and follows every change', async () => {
    const session = new FakeWorkoutSession(running().build(), running().atDemoStep(2).build());
    const { result } = await renderPlayer(session);
    expect(result.current.snapshot).toBe(session.snapshot());

    await act(async () => session.showNext());

    expect(result.current.snapshot).toBe(session.snapshot());
    expect(result.current.snapshot.current?.kind).toBe('rest');
  });

  it('enables exactly the controls the snapshot allows', async () => {
    const session = new FakeWorkoutSession(running().build());

    const { result } = await renderPlayer(session);

    expect(result.current.enabled).toEqual({
      pause: true,
      resume: false,
      skip: true,
      back: false,
      done: false,
    });
  });

  it.each([
    ['pause', 'pause'],
    ['resume', 'resume'],
    ['skip', 'skip'],
    ['back', 'back'],
    ['done', 'done'],
    ['endWorkout', 'end'],
  ] as const)('%s dispatches the "%s" command', async (action, command) => {
    const session = new FakeWorkoutSession(running().build());
    const { result } = await renderPlayer(session);

    await act(async () => result.current[action]());

    expect(session.dispatched).toEqual([{ type: command }]);
  });

  it('reports a refused command without changing anything', async () => {
    const refused = domainError('workout.commandNotAllowed', 'no', {
      command: 'done',
      phase: 'rest',
    });
    const session = new FakeWorkoutSession(running().build()).respondTo('done', refused);
    const { result } = await renderPlayer(session);

    await act(async () => result.current.done());

    expect(result.current.snapshot).toBe(session.snapshot());
    expect(result.current.refusal).toBe('That is not possible right now.');
  });

  it('stores edited values and closes the log sheet through the session', async () => {
    const session = new FakeWorkoutSession(running().build());
    const { result } = await renderPlayer(session);
    const values = { reps: 9, weight: null, distance: null, rpe: null };

    await act(async () => void result.current.saveSet(5, values));
    await act(async () => result.current.closeLogSheet());

    expect(session.loggedSets).toEqual([{ stepIndex: 5, values }]);
    expect(session.closedLogSheets).toBe(1);
  });

  it('counts the sets that were logged, not the skipped ones', async () => {
    const logs = [
      aSetLogEntry(undefined, aCompletedSetLog()),
      aSetLogEntry(undefined, aSkippedSetLog({ stepIndex: 5 })),
      aSetLogEntry(undefined, aCompletedSetLog({ stepIndex: 7 })),
    ];
    const session = new FakeWorkoutSession(
      running()
        .withSetLogs(...logs)
        .build(),
    );

    const { result } = await renderPlayer(session);

    expect(result.current.loggedSetCount).toBe(2);
  });

  it('shows values in the preferred units once they are read', async () => {
    const session = new FakeWorkoutSession(running().build());

    const { result } = await renderPlayer(session);

    await act(async () => undefined);
    expect(result.current.units).toEqual(POUNDS);
  });
});
