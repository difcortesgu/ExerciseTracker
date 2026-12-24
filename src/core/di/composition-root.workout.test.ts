import { DeleteSessionToken } from '@modules/history/application/delete-session';
import { DeleteSetLogToken } from '@modules/history/application/delete-set-log';
import { GetSessionToken } from '@modules/history/application/get-session';
import { ListSessionsToken } from '@modules/history/application/list-sessions';
import { SessionRepositoryToken } from '@modules/history/application/session-repository';
import { UpdateSetLogToken } from '@modules/history/application/update-set-log';
import { SqliteSessionRepository } from '@modules/history/infrastructure/sqlite-session-repository';
import { GetLockScreenCuesToken } from '@modules/settings/application/get-lock-screen-cues';
import { SetLockScreenCuesToken } from '@modules/settings/application/set-lock-screen-cues';
import { StartQuickWorkoutToken } from '@modules/workout/application/quick/start-quick-workout';
import {
  DiscardWorkoutToken,
  FindResumableWorkoutToken,
  ResumeWorkoutToken,
  SaveInterruptedWorkoutToken,
} from '@modules/workout/application/resume/resume-workout';
import { AudioCuePlayerToken } from '@modules/workout/application/ports/audio-cue-player';
import { StartWorkoutToken } from '@modules/workout/application/start-workout';
import { JournalStoreToken } from '@modules/workout/application/ports/journal-store';
import { TickerToken } from '@modules/workout/application/ports/ticker';
import { ExpoAudioCuePlayer } from '@modules/workout/infrastructure/expo-audio-cue-player';
import { IntervalTicker } from '@modules/workout/infrastructure/interval-ticker';
import { SqliteJournalStore } from '@modules/workout/infrastructure/sqlite-journal-store';
import { AppLifecycleToken } from '@shared/application/app-lifecycle';
import { NotificationPermissionToken } from '@shared/application/notification-permission';
import { NotificationSchedulerToken } from '@shared/application/notification-scheduler';
import { ExpoNotificationPermission } from '@shared/infrastructure/notifications/expo-notification-permission';
import { ExpoNotificationScheduler } from '@shared/infrastructure/notifications/expo-notification-scheduler';
import { ReactNativeAppLifecycle } from '@shared/infrastructure/app-state/react-native-app-lifecycle';

import type { Token } from '@shared/application/di/token';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { createTestDatabase } from '@test/support/sqlite-test-database';

import { createProductionContainer } from './composition-root';

// The beeps' native module (the jest-expo automock throws on import, ADR-006 §T5).
jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

jest.mock('expo-notifications', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-notifications')>(
    '@test/support/in-memory-expo-notifications',
  ),
);

describe('createProductionContainer: workout (S3-14, S3-15, S3-21)', () => {
  it('wires both notification ports to expo-notifications (S4-12)', () => {
    const container = createProductionContainer();

    expect(container.resolve(NotificationSchedulerToken)).toBeInstanceOf(ExpoNotificationScheduler);
    expect(container.resolve(NotificationPermissionToken)).toBeInstanceOf(
      ExpoNotificationPermission,
    );
  });

  it('wires the app lifecycle port to React Native AppState', () => {
    expect(createProductionContainer().resolve(AppLifecycleToken)).toBeInstanceOf(
      ReactNativeAppLifecycle,
    );
  });

  it('wires the workout cue adapters and the interval ticker', () => {
    const container = createProductionContainer();

    expect(container.resolve(AudioCuePlayerToken)).toBeInstanceOf(ExpoAudioCuePlayer);
    expect(container.resolve(TickerToken)).toBeInstanceOf(IntervalTicker);
  });

  it('resolves every Sprint 4 use case presentation uses (S4-21)', () => {
    const testDatabase = createTestDatabase();
    const container = createProductionContainer().register(
      SqliteDatabaseToken,
      () => testDatabase.database,
    );

    const resolvesUseCase = <T>(token: Token<T>) =>
      expect(container.resolve(token)).toEqual(expect.any(Function));

    resolvesUseCase(StartQuickWorkoutToken);
    resolvesUseCase(FindResumableWorkoutToken);
    resolvesUseCase(ResumeWorkoutToken);
    resolvesUseCase(DiscardWorkoutToken);
    resolvesUseCase(SaveInterruptedWorkoutToken);
    resolvesUseCase(ListSessionsToken);
    resolvesUseCase(GetSessionToken);
    resolvesUseCase(UpdateSetLogToken);
    resolvesUseCase(DeleteSetLogToken);
    resolvesUseCase(DeleteSessionToken);
    resolvesUseCase(GetLockScreenCuesToken);
    resolvesUseCase(SetLockScreenCuesToken);
    expect(container.resolve(SessionRepositoryToken)).toBeInstanceOf(SqliteSessionRepository);
    testDatabase.close();
  });

  it('resolves StartWorkout with everything it needs, routines included', () => {
    const testDatabase = createTestDatabase();
    const container = createProductionContainer().register(
      SqliteDatabaseToken,
      () => testDatabase.database,
    );

    expect(container.resolve(StartWorkoutToken)).toEqual(expect.any(Function));
    expect(container.resolve(JournalStoreToken)).toBeInstanceOf(SqliteJournalStore);
    testDatabase.close();
  });
});
