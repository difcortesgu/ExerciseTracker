import { BootstrapperToken } from '@core/bootstrap/bootstrapper';
import { GetExerciseReferencesToken } from '@modules/exercises/application/get-exercise-references';
import { CheckRoutineToken } from '@modules/routines/application/check-routine';
import { CreateExerciseStepToken } from '@modules/routines/application/create-exercise-step';
import { CreateRoutineToken } from '@modules/routines/application/create-routine';
import { DeleteRoutineToken } from '@modules/routines/application/delete-routine';
import { DuplicateRoutineToken } from '@modules/routines/application/duplicate-routine';
import { GetRoutineToken } from '@modules/routines/application/get-routine';
import { ListRoutinesToken } from '@modules/routines/application/list-routines';
import { PreviewRoutineToken } from '@modules/routines/application/preview-routine';
import {
  RoutineNodeFactoryToken,
  RoutineTemplateRegistryToken,
} from '@modules/routines/application/routine-editing';
import {
  RoutineReaderToken,
  RoutineWriterToken,
} from '@modules/routines/application/routine-repository';
import { SaveRoutineToken } from '@modules/routines/application/save-routine';
import { SqliteRoutineStore } from '@modules/routines/infrastructure/sqlite-routine-store';
import { GetUnitPreferencesToken } from '@modules/settings/application/get-unit-preferences';
import { SetUnitPreferencesToken } from '@modules/settings/application/set-unit-preferences';
import { UnitPreferencesStoreToken } from '@modules/settings/application/unit-preferences-store';
import { SqliteUnitPreferencesStore } from '@modules/settings/infrastructure/sqlite-unit-preferences-store';
import { SqliteDatabaseToken } from '@shared/infrastructure/db/sqlite-database';
import { aDemoRoutine } from '@test/builders/demo-routine';
import { createTestDatabase, type TestDatabase } from '@test/support/sqlite-test-database';
import { unwrap } from '@test/support/unwrap';

import { createProductionContainer } from './composition-root';
import type { Container, Resolver } from './container';

// Native module boundaries (not available in Jest). The database is replaced per test by an
// in-memory SQLite database, so the real migrations and adapters run end to end.
// The beeps' native module (the jest-expo automock throws on import, ADR-006 §T5).
jest.mock('expo-audio', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-audio')>(
    '@test/support/in-memory-expo-audio',
  ),
);
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => {
    throw new Error('no native SQLite in Jest');
  }),
}));
// Distinct v4-shaped UUIDs: seeding gives every built-in exercise its own id.
jest.mock('expo-crypto', () => {
  let issued = 0;
  return {
    randomUUID: () => {
      issued += 1;
      return `9b2f6c1e-0d7a-4c3b-8e5f-${String(issued).padStart(12, '0')}`;
    },
  };
});
jest.mock('expo-file-system', () =>
  jest.requireActual<typeof import('@test/support/in-memory-expo-file-system')>(
    '@test/support/in-memory-expo-file-system',
  ),
);
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: jest.fn() }));
jest.mock('expo-image-picker', () =>
  jest.requireActual<typeof import('@test/support/in-memory-image-picker')>(
    '@test/support/in-memory-image-picker',
  ),
);
jest.mock('expo-image-manipulator', () =>
  jest.requireActual<typeof import('@test/support/in-memory-image-manipulator')>(
    '@test/support/in-memory-image-manipulator',
  ),
);

describe('createProductionContainer: routine builder and units (Sprint 2)', () => {
  let testDatabase: TestDatabase;

  /** The production container over an in-memory SQLite database instead of the device file. */
  function createContainerOverTestDatabase(): Container {
    return createProductionContainer().register(SqliteDatabaseToken, () => testDatabase.database);
  }

  /** Runs the real migrations through the production bootstrapper. */
  async function startedContainer(): Promise<Container> {
    const container = createContainerOverTestDatabase();
    unwrap(await container.resolve(BootstrapperToken)());
    return container;
  }

  beforeEach(() => {
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    testDatabase = createTestDatabase();
  });

  afterEach(() => {
    testDatabase.close();
    jest.restoreAllMocks();
  });

  // Every token a routines or settings screen resolves through `useDependency`; a missing one
  // crashes the app.
  it.each([
    ['CreateRoutine', (r: Resolver) => r.resolve(CreateRoutineToken)],
    ['GetRoutine', (r: Resolver) => r.resolve(GetRoutineToken)],
    ['SaveRoutine', (r: Resolver) => r.resolve(SaveRoutineToken)],
    ['ListRoutines', (r: Resolver) => r.resolve(ListRoutinesToken)],
    ['DuplicateRoutine', (r: Resolver) => r.resolve(DuplicateRoutineToken)],
    ['DeleteRoutine', (r: Resolver) => r.resolve(DeleteRoutineToken)],
    ['CheckRoutine', (r: Resolver) => r.resolve(CheckRoutineToken)],
    ['PreviewRoutine', (r: Resolver) => r.resolve(PreviewRoutineToken)],
    ['CreateExerciseStep', (r: Resolver) => r.resolve(CreateExerciseStepToken)],
    ['RoutineNodeFactory', (r: Resolver) => r.resolve(RoutineNodeFactoryToken)],
    ['RoutineTemplateRegistry', (r: Resolver) => r.resolve(RoutineTemplateRegistryToken)],
    ['GetExerciseReferences', (r: Resolver) => r.resolve(GetExerciseReferencesToken)],
    ['GetUnitPreferences', (r: Resolver) => r.resolve(GetUnitPreferencesToken)],
    ['SetUnitPreferences', (r: Resolver) => r.resolve(SetUnitPreferencesToken)],
  ] as const)('registers %s, which a screen resolves', (_token, resolveToken) => {
    expect(resolveToken(createContainerOverTestDatabase())).toBeDefined();
  });

  it.each([
    ['RoutineReader', (r: Resolver) => r.resolve(RoutineReaderToken), SqliteRoutineStore],
    ['RoutineWriter', (r: Resolver) => r.resolve(RoutineWriterToken), SqliteRoutineStore],
    [
      'UnitPreferencesStore',
      (r: Resolver) => r.resolve(UnitPreferencesStoreToken),
      SqliteUnitPreferencesStore,
    ],
  ] as const)('wires the %s port to its SQLite adapter', (_port, resolvePort, adapter) => {
    expect(resolvePort(createContainerOverTestDatabase())).toBeInstanceOf(adapter);
  });

  it('keeps a saved routine in the migrated app database', async () => {
    const container = await startedContainer();
    unwrap(await container.resolve(SaveRoutineToken)(aDemoRoutine()));

    const reloaded = unwrap(await container.resolve(GetRoutineToken)(aDemoRoutine().id));

    expect(reloaded).toEqual(aDemoRoutine());
  });

  it('keeps the chosen units in the migrated app database', async () => {
    const container = await startedContainer();
    unwrap(
      await container.resolve(SetUnitPreferencesToken)({ weight: 'lb', distance: 'imperial' }),
    );

    expect(await container.resolve(GetUnitPreferencesToken)()).toEqual({
      ok: true,
      value: { weight: 'lb', distance: 'imperial' },
    });
  });
});
