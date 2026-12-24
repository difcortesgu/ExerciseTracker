import { AudioCuePlayerToken } from '@modules/workout/application/ports/audio-cue-player';
import { StartWorkoutToken } from '@modules/workout/application/start-workout';
import { JournalStoreToken } from '@modules/workout/application/ports/journal-store';
import { TickerToken } from '@modules/workout/application/ports/ticker';
import { ExpoAudioCuePlayer } from '@modules/workout/infrastructure/expo-audio-cue-player';
import { IntervalTicker } from '@modules/workout/infrastructure/interval-ticker';
import { SqliteJournalStore } from '@modules/workout/infrastructure/sqlite-journal-store';
import { AppLifecycleToken } from '@shared/application/app-lifecycle';
import { ReactNativeAppLifecycle } from '@shared/infrastructure/app-state/react-native-app-lifecycle';

import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { createTestDatabase } from '@test/support/sqlite-test-database';

import { createProductionContainer } from './composition-root';

// The beeps' native module (the jest-expo automock throws on import, ADR-006 §T5).
jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);

describe('createProductionContainer: workout (S3-14, S3-15, S3-21)', () => {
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
